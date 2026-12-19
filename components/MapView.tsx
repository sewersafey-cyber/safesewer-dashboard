"use client";
import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { STATUS_COLOR, statusLabel, ago, mhHref } from "./ui";
import { located } from "@/lib/helpers";

// Bundlers cannot resolve MapLibre's web worker, so it is served from /public (copied from node_modules/maplibre-gl/dist).
if (typeof window !== "undefined") maplibregl.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");

// Free vector basemaps from OpenFreeMap (OpenStreetMap data, no API key, no usage limit).
// Satellite: Esri World Imagery raster tiles (free with attribution).
const STYLE = {
  light: "https://tiles.openfreemap.org/styles/liberty",
  dark: "https://tiles.openfreemap.org/styles/dark",
};
const SATELLITE: any = {
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    sat: { type: "raster", tileSize: 256, maxzoom: 19, attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"] },
    ref: { type: "raster", tileSize: 256, maxzoom: 19,
      tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"] },
  },
  layers: [{ id: "sat", type: "raster", source: "sat" }, { id: "ref", type: "raster", source: "ref" }],
};

// Small white glyph inside each pin, so status is not shown by colour alone.
const GLYPH: Record<string, string> = {
  danger: "M12 4 3 19h18L12 4Zm0 6v4m0 3v.01", warning: "M12 7v6m0 4v.01", no_alert: "m6 12 4 4 8-8", offline: "M5 5l14 14M19 5 5 19",
};
const glyph = (s: string) => `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="${GLYPH[s] || GLYPH.offline}"/></svg>`;
const esc = (v: any) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[c]);

type Mode = "map" | "satellite";


export default function MapView({ manholes: all }: { manholes: any[] }) {
  const manholes = located(all);
  const hasLoc = manholes.length > 0;
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const markers = useRef<Record<string, { mk: maplibregl.Marker; pin: HTMLDivElement; pop: maplibregl.Popup }>>({});
  const data = useRef<any[]>([]);
  const mode = useRef<Mode>("map");
  const fitted = useRef(false);

  const flowGeo = () => ({
    type: "FeatureCollection",
    features: data.current.flatMap((mh) => (mh.downstream || []).map((d: string) => data.current.find((x) => x.id === d)).filter(Boolean)
      .map((t: any) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [[mh.lon, mh.lat], [t.lon, t.lat]] } }))),
  });
  // (Re)add the flow-direction lines after every style change.
  const addFlow = () => {
    const m = map.current;
    if (!m || !m.isStyleLoaded() || m.getSource("flow")) return;
    const dark = mode.current === "satellite" || document.documentElement.dataset.theme === "dark";
    m.addSource("flow", { type: "geojson", data: flowGeo() as any });
    m.addLayer({ id: "flow-casing", type: "line", source: "flow", paint: { "line-color": dark ? "#0F172A" : "#FFFFFF", "line-width": 7, "line-opacity": 0.7 }, layout: { "line-cap": "round" } });
    m.addLayer({ id: "flow", type: "line", source: "flow", paint: { "line-color": dark ? "#2DD4BF" : "#0B5E64", "line-width": 3.5, "line-dasharray": [2, 1.6] }, layout: { "line-cap": "round" } });
  };
  const setStyle = () => {
    const m = map.current;
    if (!m) return;
    const dark = document.documentElement.dataset.theme === "dark";
    m.setStyle(mode.current === "satellite" ? SATELLITE : dark ? STYLE.dark : STYLE.light);
    el.current?.classList.toggle("sat", mode.current === "satellite");
    el.current?.querySelectorAll(".map-switch button").forEach((b) => b.classList.toggle("on", (b as HTMLElement).dataset.mode === mode.current));
  };

  useEffect(() => {
    if (!el.current || map.current || !hasLoc) return;
    const dark = document.documentElement.dataset.theme === "dark";
    const m = new maplibregl.Map({
      container: el.current, style: dark ? STYLE.dark : STYLE.light, center: [manholes[0].lon, manholes[0].lat], zoom: 16,
      attributionControl: { compact: true }, cooperativeGestures: false, scrollZoom: false, dragRotate: false, pitchWithRotate: false,
    });
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    // Map / Satellite switch
    const sw = document.createElement("div");
    sw.className = "map-switch maplibregl-ctrl";
    sw.innerHTML = `<button data-mode="map" class="on">Map</button><button data-mode="satellite">Satellite</button>`;
    sw.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { mode.current = (b as HTMLElement).dataset.mode as Mode; setStyle(); }));
    m.addControl({ onAdd: () => sw, onRemove: () => sw.remove() } as any, "top-right");
    m.on("styledata", addFlow);
    m.on("load", addFlow);
    // Follow the dashboard's light / dark theme.
    const themeObs = new MutationObserver(() => mode.current === "map" && setStyle());
    themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const ro = new ResizeObserver(() => m.resize());
    ro.observe(el.current);
    return () => { ro.disconnect(); themeObs.disconnect(); m.remove(); map.current = null; markers.current = {}; fitted.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLoc]);

  useEffect(() => {
    const m = map.current;
    if (!m || !manholes.length) return;
    // a manhole that has not got a location yet is simply not drawn
    data.current = manholes;
    const src = m.getSource("flow") as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(flowGeo() as any); else addFlow();
    for (const mh of manholes) {
      const g = mh.latest?.gas_raw || {};
      const html = `<div class="mp-pop"><b>${esc(mh.id)}</b> ${mh.simulated ? '<span class="tag-sim">SIMULATED</span>' : ""}<div class="muted">${esc(mh.name)}</div>
        <span class="status ${esc(mh.status)}">${statusLabel(mh.status)}</span>
        <div>Water level: <b>${mh.latest?.water_level_cm == null ? "no reading" : Number(mh.latest.water_level_cm).toFixed(1) + " cm"}</b></div>
        <div class="muted">Gas raw (not ppm): ${g.mq136 ?? "-"} / ${g.mq7 ?? "-"} / ${g.mq4 ?? "-"} · ${ago(mh.last_seen)}</div>
        <a href="${mhHref(mh.id)}">Open manhole →</a></div>`;
      let e = markers.current[mh.id];
      if (!e) {
        const wrap = document.createElement("div");
        wrap.className = "mp-marker";
        wrap.innerHTML = `<div class="mh-marker"></div><span class="mp-label">${esc(mh.id)}</span>`;
        const pin = wrap.firstElementChild as HTMLDivElement;
        const pop = new maplibregl.Popup({ offset: 18, closeButton: false, maxWidth: "260px" });
        const mk = new maplibregl.Marker({ element: wrap, anchor: "left", offset: [-14, 0] }).setLngLat([mh.lon, mh.lat]).setPopup(pop).addTo(m);
        e = markers.current[mh.id] = { mk, pin, pop };
      }
      e.pin.style.background = STATUS_COLOR[mh.status] || "#64748B";
      e.pin.className = "mh-marker" + (mh.status === "danger" ? " pulse" : "");
      e.pin.innerHTML = glyph(mh.status);
      e.pop.setHTML(html);
    }
    if (!fitted.current) {
      const b = new maplibregl.LngLatBounds();
      manholes.forEach((x) => b.extend([x.lon, x.lat]));
      m.fitBounds(b, { padding: { top: 60, bottom: 80, left: 70, right: 150 }, maxZoom: 17, duration: 0 });
      m.once("load", () => m.fitBounds(b, { padding: { top: 60, bottom: 80, left: 70, right: 150 }, maxZoom: 17, duration: 0 }));
      fitted.current = true;
    }
  }, [all, hasLoc]);

  if (!manholes.length)
    return <div id="map" className="map-empty"><div><b>No location yet</b><br /><span className="small muted">
      The map appears once a node reports a GPS fix (NODE_1 / NODE_2), or an admin sets the manhole&apos;s location.</span></div></div>;
  return <div id="map" ref={el} />;
}
