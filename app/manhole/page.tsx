"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, PrioChip, N, SimTag, ago, fmtT, alertText, Legend, Loading, GAS, SERIES, TASK_TYPES } from "@/components/ui";
import LineChart, { limitLine } from "@/components/LineChart";
import { DrpView, ShiView } from "@/components/Scores";
import AckButton from "@/components/AckButton";
import { waterLim, isoAt, HOUR, exportCsv } from "@/lib/helpers";

function Profile() {
  const id = useSearchParams().get("id") || "MH-PN-001";
  const { api, limits, toast } = useApp();
  const [range, setRange] = useState(6);
  const { data, error } = usePoll(async (a) => {
    const to = Date.now(), from = to - range * HOUR, e = encodeURIComponent(id);
    const [m, rd, sc, al, sg, tk] = await Promise.all([
      a.get(`/manholes/${e}`), a.get(`/manholes/${e}/readings?from=${isoAt(from)}&to=${isoAt(to)}`), a.get(`/manholes/${e}/scores`),
      a.get(`/alerts?manhole_id=${e}`), a.get(`/suggestions?manhole_id=${e}`), a.get(`/tasks?manhole_id=${e}`),
    ]);
    return { from, to, m, rd, sc, al, sg, tk };
  }, [id, range]);

  if (!data) return <><h1>{id}</h1><Loading error={error} /></>;
  const { from, to, m, rd, sc, al, sg, tk } = data;
  const r = m.latest || { gas_raw: {} };
  const wl = waterLim(limits, m.depth_cm);
  const pts = (f: (x: any) => any) => rd.readings.map((x: any) => ({ x: Date.parse(x.ts), y: f(x) }));
  const water = [{ label: "Water level (cm)", data: pts((x) => x.water_level_cm), borderColor: SERIES[0] },
    limitLine("Warning limit", wl.warning, from, to, "#e0a000"), limitLine("Danger limit", wl.danger, from, to, "#dc3c3d")];
  const gas = Object.entries(GAS).map(([k, [lbl, col]]) => ({ label: lbl, data: pts((x) => x.gas_raw?.[k]), borderColor: col }));
  const sgl = (sg.suggestions || []).filter((s: any) => s.key !== "suggest.none");

  return (
    <>
      <div className="row">
        <h1>{m.id} <SimTag x={m} /></h1><Chip s={m.status} /><span className="spacer" />
        <span className="small muted">Range</span>
        {[1, 6, 24, 48].map((h) => <button key={h} className={`btn small ${h === range ? "" : "ghost"}`} onClick={() => setRange(h)}>{h} h</button>)}
        <button className="btn small ghost" onClick={async () => toast(`CSV downloaded (${await exportCsv(api, id, Date.now() - range * HOUR, Date.now())} rows)`)}>⬇ CSV</button>
      </div>
      <p className="sub">{m.name} · {m.area} · depth {m.depth_cm} cm · device {m.device_id} · upstream: {(m.upstream || []).join(", ") || "none"} · downstream: {(m.downstream || []).join(", ") || "none"}</p>
      <div className="grid g3">
        <div className="card"><h2>Latest reading</h2>
          <div className="kv">
            <div>Time</div><div>{fmtT(r.ts)} ({ago(r.ts)})</div>
            <div>Water level</div><div><N v={r.water_level_cm} d={1} /> cm <span className="small muted">(sensor to water <N v={r.water_distance_cm} d={1} /> cm)</span></div>
            <div>MQ-136 raw</div><div><N v={r.gas_raw?.mq136} /></div><div>MQ-7 raw</div><div><N v={r.gas_raw?.mq7} /></div><div>MQ-4 raw</div><div><N v={r.gas_raw?.mq4} /></div>
            <div>Sensors warm</div><div>{r.gas_warm ? "yes" : "warming up (no gas alerts yet)"}</div>
            <div>Temp / humidity</div><div><N v={r.temp_c} d={1} /> °C / <N v={r.rh_pct} /> %</div>
            <div>Battery / signal</div><div><N v={r.battery_v} d={2} /> V / <N v={r.rssi_dbm} /> dBm</div>
          </div>
        </div>
        <div className="card"><h2>Drainage Recovery Profile (DRP)</h2><DrpView d={sc.drp} /></div>
        <div className="card"><h2>Sewer Health Index (SHI)</h2><ShiView s={sc.shi} /></div>
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card"><h2>Water level (cm above manhole bottom)</h2>
          <Legend items={[["Water level", SERIES[0]], [`Warning limit (${wl.warning} cm)`, "#e0a000", true], [`Danger limit (${wl.danger} cm)`, "#dc3c3d", true]]} />
          <LineChart datasets={water} yTitle="cm" yMin={0} xMin={from} xMax={to} /></div>
        <div className="card"><h2>Gas trend (raw sensor value, not ppm)</h2>
          <Legend items={Object.values(GAS)} />
          <LineChart datasets={gas} yTitle="raw ADC (0-4095)" xMin={from} xMax={to} /></div>
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card"><h2>Alerts at this manhole</h2>
          {al.length ? <table><tbody>{al.slice(0, 12).map((a: any) => (
            <tr key={a.id}><td><Chip s={a.level} /></td><td>{alertText(a)}<div className="small muted">{fmtT(a.created_at)}</div></td><td><Chip s={a.status} /></td>
              <td>{a.status === "open" ? <AckButton id={a.id} /> : <span className="small muted">{a.acknowledged_by || ""}</span>}</td></tr>))}</tbody></table>
            : <p className="muted">No alerts recorded.</p>}
        </div>
        <div className="card"><h2>Suggested actions</h2>
          {sgl.length ? sgl.map((s: any, i: number) => <p key={i}><PrioChip p={s.priority} /> {s.text}</p>) : <p className="muted">Nothing suggested right now.</p>}
          <h2 style={{ marginTop: 14 }}>Tasks</h2>
          {tk.length ? tk.map((t: any) => <div key={t.id} className="small">{t.id} · {TASK_TYPES[t.type] || t.type} · <b>{t.status}</b> · {t.note}</div>) : <p className="muted small">No tasks.</p>}
        </div>
      </div>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<p className="muted">Loading…</p>}><Profile /></Suspense>;
}
