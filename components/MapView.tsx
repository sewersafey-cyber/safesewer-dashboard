"use client";
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { STATUS_COLOR, statusIcon, statusLabel, ago, mhHref } from "./ui";

const esc = (v: any) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" } as any)[c]);

export default function MapView({ manholes }: { manholes: any[] }) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<Record<string, L.Marker>>({});
  const lines = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!el.current || map.current) return;
    map.current = L.map(el.current, { scrollWheelZoom: false }).setView([18.53, 73.848], 16);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(map.current);
    lines.current = L.layerGroup().addTo(map.current);
    return () => { map.current?.remove(); map.current = null; markers.current = {}; };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m || !manholes.length) return;
    const first = Object.keys(markers.current).length === 0;
    lines.current!.clearLayers();
    for (const mh of manholes) for (const d of mh.downstream || []) {
      const t = manholes.find((x) => x.id === d);
      if (t) L.polyline([[mh.lat, mh.lon], [t.lat, t.lon]], { color: "#1d4f91", weight: 3, opacity: 0.6, dashArray: "6 6" }).addTo(lines.current!);
    }
    for (const mh of manholes) {
      const icon = L.divIcon({ className: "", iconSize: [28, 28],
        html: `<div class="mh-marker" style="width:28px;height:28px;background:${STATUS_COLOR[mh.status] || "#888"}">${statusIcon(mh.status)}</div>` });
      const g = mh.latest?.gas_raw || {};
      const popup = `<b>${esc(mh.id)}</b> ${mh.simulated ? '<span class="tag-sim">SIMULATED</span>' : ""}<br>${esc(mh.name)}<br>
        <span class="status ${esc(mh.status)}">${statusIcon(mh.status)} ${statusLabel(mh.status)}</span><br>
        Water level: ${mh.latest?.water_level_cm == null ? "no reading" : Number(mh.latest.water_level_cm).toFixed(1) + " cm"}<br>
        MQ-136 / MQ-7 / MQ-4 raw: ${g.mq136 ?? "-"} / ${g.mq7 ?? "-"} / ${g.mq4 ?? "-"}<br>Last seen ${ago(mh.last_seen)}<br>
        <a href="${mhHref(mh.id)}">Open profile →</a>`;
      if (!markers.current[mh.id]) {
        markers.current[mh.id] = L.marker([mh.lat, mh.lon], { icon }).addTo(m).bindTooltip(mh.id, { permanent: true, direction: "right", offset: [12, 0], className: "mh-label" });
        markers.current[mh.id].bindPopup(popup);
      }
      const mk = markers.current[mh.id];
      mk.setIcon(icon);
      mk.setPopupContent(popup);
    }
    if (first) m.fitBounds(manholes.map((x) => [x.lat, x.lon]) as any, { padding: [40, 40] });
  }, [manholes]);

  return <div id="map" ref={el} />;
}
