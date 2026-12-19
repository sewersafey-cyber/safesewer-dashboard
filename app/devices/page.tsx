"use client";
import Link from "next/link";
import Icon from "@/components/Icon";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, Loading, SimTag, ago, mhHref } from "@/components/ui";
import { Battery, Signal } from "@/components/Meters";

// Health of every part inside one monitoring unit.
// "ok" = working, "attn" = working but needs attention, "bad" = stopped / failing, "na" = not reported.
type H = "ok" | "attn" | "bad" | "na";
const H_LABEL: Record<H, string> = { ok: "Working", attn: "Check", bad: "Stopped", na: "Not reported" };
const H_ICON: Record<H, string> = { ok: "check", attn: "warning", bad: "danger", na: "offline" };
type Part = { icon: string; name: string; role: string; value: string; h: H; note?: string };

const upFor = (s?: number) => {
  if (s == null) return null;
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
};
// Sensor status text from the device, e.g. "ok", "fix", "missed 69 of 2880", "error", "no fix".
function sensorH(v: any, offline: boolean): [H, string | undefined] {
  if (offline) return ["na", "No data while the unit is offline"];
  if (v == null) return ["na", undefined];
  if (v === "ok" || v === "fix") return ["ok", undefined];
  const m = String(v).match(/missed (\d+) of (\d+)/);
  if (m) { const pct = (Number(m[1]) / Math.max(1, Number(m[2]) + Number(m[1]))) * 100; return [pct > 50 ? "bad" : "attn", `${m[1]} readings missed in 24 h (${pct.toFixed(1)}%)`]; }
  return ["bad", String(v)];
}

function parts(d: any, r: any, lowV: number): Part[] {
  const off = !d.online, s = d.sensors || {}, g = r?.gas_raw || {};
  const mq = (k: string, gas: string, icon = "gas"): Part => {
    const [h, note] = sensorH(s[k], off);
    const warming = r && r.gas_warm === false;
    return { icon, name: `${k.toUpperCase().replace("MQ", "MQ-")} gas sensor`, role: `Senses ${gas} · raw, not ppm`,
      value: g[k] != null ? `${g[k]} / 4095 raw` : "–", h: warming && h === "ok" ? "attn" : h, note: warming ? "Heater still warming up, values not ready" : note };
  };
  const [usH, usNote] = sensorH(s.ultrasonic, off);
  const [thH, thNote] = sensorH(s.aht20, off);
  const [gpsH, gpsNote] = sensorH(s.gps, off);
  const rssi = d.rssi_dbm;
  const total = (d.readings_24h ?? 0) + (d.missed_readings ?? 0);
  return [
    { icon: "device", name: "ESP32 controller", role: "Reads sensors, sends data", value: off ? `last seen ${ago(d.last_seen)}` : `up ${upFor(d.uptime_s) || "–"} · v${d.fw}`,
      h: off ? "bad" : "ok", note: off ? "No data received. Check power and radio." : total ? `${Math.round((d.readings_24h / total) * 100)}% of readings received (24 h)` : undefined },
    { icon: "branch", name: "Radio link", role: "Carries readings to the server", value: rssi == null ? "–" : `${rssi} dBm`,
      h: off ? "bad" : rssi == null ? "na" : rssi <= -80 ? "attn" : "ok", note: !off && rssi != null && rssi <= -80 ? "Weak signal: readings may drop" : undefined },
    { icon: "battery", name: "Battery", role: "Powers the unit", value: d.battery_v == null ? "–" : `${Number(d.battery_v).toFixed(2)} V`,
      h: d.battery_v == null ? "na" : d.battery_v < lowV ? "attn" : "ok", note: d.battery_v != null && d.battery_v < lowV ? "Low: replace or charge soon" : undefined },
    mq("mq136", "H₂S"), mq("mq7", "CO"), mq("mq4", "methane", "flame"),
    { icon: "drop", name: "Ultrasonic sensor", role: "Measures water level", value: r?.water_level_cm != null ? `${Math.round(r.water_level_cm)} cm water` : "–", h: usH, note: usNote },
    { icon: "gauge", name: "AHT20 sensor", role: "Temperature and humidity", value: r?.temp_c != null ? `${r.temp_c} °C · ${r.rh_pct} %` : "–", h: thH, note: thNote },
    { icon: "map", name: "GPS module", role: "Confirms unit location", value: r?.gps?.lat != null ? `${Number(r.gps.lat).toFixed(4)}, ${Number(r.gps.lon).toFixed(4)}` : "–", h: gpsH, note: gpsNote },
  ];
}

export default function Devices() {
  const { limits } = useApp();
  const { data, error } = usePoll(async (api) => {
    const [dv, mh] = await Promise.all([api.get("/devices"), api.get("/manholes").catch(() => [])]);
    return { dv, mh };
  });
  const latest = (id: string) => (data?.mh || []).find((m: any) => m.id === id)?.latest;
  const units = (data?.dv || []).slice().sort((a: any, b: any) => a.id.localeCompare(b.id))
    .map((d: any) => ({ d, p: parts(d, latest(d.manhole_id), limits.low_battery_v) }));
  const allParts = units.flatMap((u: any) => u.p);
  const n = (h: H) => allParts.filter((p: Part) => p.h === h).length;

  return (
    <>
      <div className="dev-sum">
        <div><Icon name="device" size={18} /><b>{units.filter((u: any) => u.d.online).length}</b> of {units.length} units online</div>
        <div className="ok"><Icon name="check" size={18} /><b>{n("ok")}</b> parts working</div>
        <div className={n("attn") ? "warn" : ""}><Icon name="warning" size={18} /><b>{n("attn")}</b> need a check</div>
        <div className={n("bad") ? "bad" : ""}><Icon name="danger" size={18} /><b>{n("bad")}</b> stopped</div>
        <span className="small muted">A part that has stopped gives no warnings. Fix red first, then orange.</span>
      </div>
      {!data ? <Loading error={error} /> : (
        <div className="dev-grid2">
          {units.map(({ d, p }: any) => {
            const worst: H = p.some((x: Part) => x.h === "bad") ? "bad" : p.some((x: Part) => x.h === "attn") ? "attn" : "ok";
            const working = p.filter((x: Part) => x.h === "ok").length;
            return (
              <div key={d.id} className={"card dev-unit h-" + worst}>
                <div className="dev-unit-head">
                  <div><div className="nowrap"><b className="mono dev-id">{d.id}</b> <SimTag x={d} /></div>
                    <div className="small muted">in <Link href={mhHref(d.manhole_id)}>{d.manhole_id}</Link> · last reading {ago(d.last_seen)}</div></div>
                  <span className="spacer" />
                  <div className="dev-score"><b>{working}<span>/{p.length}</span></b><span className="small muted">parts working</span></div>
                  {d.online ? <Chip s="no_alert" label="Online" /> : <Chip s="offline" />}
                </div>
                <div className="dev-quick">
                  <div><span className="lbl">Battery</span><Battery v={d.battery_v} low={limits.low_battery_v} /></div>
                  <div><span className="lbl">Signal</span><Signal dbm={d.rssi_dbm} /></div>
                  <div><span className="lbl">Missed readings (24 h)</span><b>{d.missed_readings ?? "–"}</b></div>
                </div>
                <div className="parts">
                  {p.map((x: Part) => (
                    <div key={x.name} className={"part " + x.h}>
                      <span className="part-ic"><Icon name={x.icon} size={16} /></span>
                      <span className="part-name"><b>{x.name}</b><span>{x.note || x.role}</span></span>
                      <span className="part-val">{x.value}</span>
                      <span className={"part-st " + x.h}><Icon name={H_ICON[x.h]} size={12} />{H_LABEL[x.h]}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
