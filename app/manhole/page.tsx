"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, PrioChip, N, SimTag, ago, fmtT, alertText, Legend, Loading, Empty, GAS, SERIES, LIMIT_COLOR, TASK_TYPES } from "@/components/ui";
import Icon from "@/components/Icon";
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
    limitLine("Warning limit", wl.warning, from, to, LIMIT_COLOR.warning), limitLine("Danger limit", wl.danger, from, to, LIMIT_COLOR.danger)];
  const gas = Object.entries(GAS).map(([k, [lbl, col]]) => ({ label: lbl, data: pts((x) => x.gas_raw?.[k]), borderColor: col }));
  const sgl = (sg.suggestions || []).filter((s: any) => s.key !== "suggest.none");

  const openAl = al.filter((a: any) => a.status !== "closed");
  const pastAl = al.filter((a: any) => a.status === "closed");
  const openTk = tk.filter((t: any) => t.status !== "done");
  return (
    <>
      <div className="card" style={{ marginBottom: 14, padding: "12px 16px", borderLeft: `4px solid var(--${m.status === "no_alert" ? "ok" : m.status === "offline" ? "offline" : m.status})` }}>
        <div className="row">
          <h1 style={{ margin: 0 }}>{m.id}</h1><Chip s={m.status} /><SimTag x={m} />
          <span className="small muted" style={{ minWidth: 0, flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.name} · {m.area} · depth {m.depth_cm} cm · device {m.device_id} · flow {(m.upstream || []).join(", ") || "start"} → {m.id} → {(m.downstream || []).join(", ") || "end"} · read {ago(r.ts)}</span>
          <div className="tabs no-print" aria-label="Time range">{[1, 6, 24, 48].map((h) => <button key={h} className={h === range ? "on" : ""} onClick={() => setRange(h)}>{h} h</button>)}</div>
          <a className="btn small no-print" href="/tasks/"><Icon name="tasks" size={14} />Assign task</a>
          <button className="btn small ghost no-print" onClick={async () => toast(`CSV downloaded (${await exportCsv(api, id, Date.now() - range * HOUR, Date.now())} rows)`)}><Icon name="download" size={14} />CSV</button>
        </div>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(0, 2fr) minmax(240px, 1.2fr)" }}>
        <div className="card"><h2>Water level <span className="small muted">cm above bottom</span></h2>
          <Legend items={[["Water", SERIES[0]], [`Warning ${wl.warning} cm`, LIMIT_COLOR.warning, true], [`Danger ${wl.danger} cm`, LIMIT_COLOR.danger, true]]} />
          <LineChart datasets={water} yTitle="cm" yMin={0} xMin={from} xMax={to} height={170} /></div>
        <div className="card"><h2>Gas trend <span className="small muted">raw sensor value, not ppm</span></h2>
          <Legend items={Object.values(GAS)} />
          <LineChart datasets={gas} yTitle="raw (0-4095)" xMin={from} xMax={to} height={170} /></div>
        <div className="card"><h2>Latest reading</h2>
          <div className="kv small">
            <div>Water level</div><div><b><N v={r.water_level_cm} d={1} /> cm</b></div>
            <div>MQ-136 raw</div><div><N v={r.gas_raw?.mq136} /></div><div>MQ-7 raw</div><div><N v={r.gas_raw?.mq7} /></div><div>MQ-4 raw</div><div><N v={r.gas_raw?.mq4} /></div>
            <div>Gas sensors</div><div>{r.gas_warm ? "warm" : "warming up"}</div>
            <div>Temp / RH</div><div><N v={r.temp_c} d={1} /> °C / <N v={r.rh_pct} /> %</div>
            <div>Battery</div><div><N v={r.battery_v} d={2} /> V</div>
            <div>Signal</div><div><N v={r.rssi_dbm} /> dBm</div>
            <div>Time</div><div>{fmtT(r.ts)}</div>
          </div>
        </div>
      </div>

      <div className="grid g3" style={{ marginTop: 14 }}>
        <div className="card"><h2>Drainage Recovery (DRP)</h2><DrpView d={sc.drp} /></div>
        <div className="card"><h2>Sewer Health Index (SHI)</h2><ShiView s={sc.shi} /></div>
        <div className="card"><h2>Alerts &amp; actions</h2>
          {openAl.length ? openAl.slice(0, 4).map((a: any) => (
            <div key={a.id} className="attn"><Chip s={a.level} /><div className="what"><div className="small strong">{alertText(a)}</div><div className="sub2">{fmtT(a.created_at)} · {a.status}</div></div>
              {a.status === "open" && <AckButton id={a.id} />}</div>))
            : <div className="small muted" style={{ marginBottom: 8 }}>No open alerts here. {pastAl.length ? `${pastAl.length} closed in the history.` : ""}</div>}
          {sgl.map((s: any, i: number) => <div key={i} className="attn"><PrioChip p={s.priority} /><div className="what small">{s.text}</div></div>)}
          <div className="small muted" style={{ marginTop: 8 }}>{openTk.length ? `${openTk.length} open task(s): ${openTk.map((t: any) => `${TASK_TYPES[t.type] || t.type} (${t.status})`).join(", ")}` : "No open tasks."}</div>
        </div>
      </div>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<p className="muted">Loading…</p>}><Profile /></Suspense>;
}
