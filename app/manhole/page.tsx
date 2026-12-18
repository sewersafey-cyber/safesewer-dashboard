"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, PrioChip, N, SimTag, ago, fmtT, alertText, Legend, Loading, GAS, SERIES, LIMIT_COLOR, TASK_TYPES, SAFETY } from "@/components/ui";
import Icon from "@/components/Icon";
import LineChart, { limitLine } from "@/components/LineChart";
import { ShiView } from "@/components/Scores";
import AckButton from "@/components/AckButton";
import { waterLim, isoAt, HOUR, exportCsv } from "@/lib/helpers";

// Plain-language level for each tile: ok (green), watch (amber), bad (red), none (grey).
type Lvl = "ok" | "watch" | "bad" | "none";
const LVL_VAR: Record<Lvl, string> = { ok: "ok", watch: "warning", bad: "danger", none: "offline" };
const LVL_CHIP: Record<Lvl, string> = { ok: "no_alert", watch: "warning", bad: "danger", none: "offline" };

function Tile({ icon, label, value, unit, word, lvl, note, children }:
  { icon: string; label: string; value: React.ReactNode; unit?: string; word: string; lvl: Lvl; note?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="card mtile" style={{ borderTop: `3px solid var(--${LVL_VAR[lvl]})` }}>
      <div className="mtile-head"><Icon name={icon} size={16} /><span>{label}</span></div>
      <div className="mtile-val">{value}{unit && <small>{unit}</small>}</div>
      <Chip s={LVL_CHIP[lvl]} label={word} />
      {note && <div className="mtile-note">{note}</div>}
      {children}
    </div>
  );
}

function Profile() {
  const id = useSearchParams().get("id") || "MH-PN-001";
  const { api, limits, toast } = useApp();
  const [range, setRange] = useState(6);
  const [chart, setChart] = useState<"water" | "gas">("water");
  const { data, error } = usePoll(async (a) => {
    const to = Date.now(), from = to - range * HOUR, e = encodeURIComponent(id);
    const [m, rd, sc, al, sg, tk] = await Promise.all([
      a.get(`/manholes/${e}`), a.get(`/manholes/${e}/readings?from=${isoAt(from)}&to=${isoAt(to)}`), a.get(`/manholes/${e}/scores`),
      a.get(`/alerts?manhole_id=${e}`), a.get(`/suggestions?manhole_id=${e}`), a.get(`/tasks?manhole_id=${e}`),
    ]);
    return { from, to, m, rd, sc, al, sg, tk };
  }, [id, range]);

  if (!data) return <Loading error={error} />;
  const { from, to, m, rd, sc, al, sg, tk } = data;
  const r = m.latest || { gas_raw: {} };
  const wl = waterLim(limits, m.depth_cm);
  const pts = (f: (x: any) => any) => rd.readings.map((x: any) => ({ x: Date.parse(x.ts), y: f(x) }));
  const sgl = (sg.suggestions || []).filter((s: any) => s.key !== "suggest.none");
  const openAl = al.filter((a: any) => a.status !== "closed");
  const openTk = tk.filter((t: any) => t.status !== "done");
  const offline = m.status === "offline";

  // ---- water ----
  const w = r.water_level_cm;
  const pct = w != null && m.depth_cm ? Math.round((w / m.depth_cm) * 100) : null;
  const wLvl: Lvl = w == null || offline ? "none" : w >= wl.danger ? "bad" : w >= wl.warning ? "watch" : "ok";
  const wWord = wLvl === "none" ? "No reading" : wLvl === "bad" ? "Above danger line" : wLvl === "watch" ? "Above warning line" : "Below warning line";

  // ---- gas: judged by the server's gas alerts (fixed limits on rise above this manhole's baseline) ----
  const gasAl = openAl.filter((a: any) => a.type === "gas_rise" || a.type === "gas_and_stagnant");
  const gasTop = gasAl.find((a: any) => a.level === "danger") || gasAl[0];
  const trend = (k: string) => {
    const v = rd.readings.map((x: any) => x.gas_raw?.[k]).filter((x: any) => x != null).sort((a: number, b: number) => a - b);
    const last = r.gas_raw?.[k];
    if (!v.length || last == null) return 0;
    const med = v[Math.floor(v.length / 2)];
    return med ? (last - med) / med : 0;
  };
  const rising = Object.keys(GAS).filter((k) => trend(k) > 0.15);
  const gLvl: Lvl = offline || !r.gas_raw || r.gas_raw.mq136 == null ? "none" : !r.gas_warm ? "none" : gasTop ? (gasTop.level === "danger" ? "bad" : "watch") : rising.length ? "watch" : "ok";
  const gWord = gLvl === "none" ? (r.gas_warm === false ? "Sensors warming up" : "No reading") : gasTop ? (gasTop.level === "danger" ? "Gas danger alert" : "Gas warning") : rising.length ? "Rising, no alert yet" : "Steady, no gas alert";

  // ---- drainage (DRP) ----
  const d = sc.drp, ev = d?.latest_event;
  const dOk = d && d.status === "ok" && ev;
  const notDrained = dOk && ev.recovery_status === "not_recovered";
  const dLvl: Lvl = !dOk ? "none" : notDrained || d.score > 60 ? "bad" : d.score > 30 ? "watch" : "ok";
  const dWord = !dOk ? (d?.status === "insufficient_history" ? "Still learning" : "No flow event yet") : notDrained ? "Not drained yet" : d.score > 60 ? "Very slow" : d.score > 30 ? "Slower than usual" : "Drains normally";

  // ---- pipe health (SHI) ----
  const shi = sc.shi;
  const sScore = shi && shi.status !== "insufficient_data" ? shi.score : null;
  const sLvl: Lvl = sScore == null ? "none" : sScore <= 40 ? "bad" : sScore <= 70 ? "watch" : "ok";
  const sWord = sScore == null ? "Not enough data" : sScore <= 40 ? "Poor: plan maintenance" : sScore <= 70 ? "Fair: keep watching" : "Good";

  // ---- device ----
  const lowBat = r.battery_v != null && r.battery_v < limits.low_battery_v;
  const weak = r.rssi_dbm != null && r.rssi_dbm < -80;
  const devLvl: Lvl = offline ? "bad" : lowBat || weak ? "watch" : "ok";
  const devWord = offline ? "Offline" : lowBat ? "Battery low" : weak ? "Weak signal" : "Working";

  // ---- one-sentence summary ----
  const issues = [
    wLvl === "bad" || wLvl === "watch" ? `water ${wWord.toLowerCase()}` : null,
    gLvl === "bad" || gLvl === "watch" ? (gasTop ? `gas ${gasTop.level} alert` : "gas rising") : null,
    dLvl === "bad" || dLvl === "watch" ? `drainage ${dWord.toLowerCase()}` : null,
    devLvl !== "ok" ? `device ${devWord.toLowerCase()}` : null,
  ].filter(Boolean);
  const verdict = offline ? "No data from this manhole. Treat conditions as unknown."
    : issues.length ? `Needs attention: ${issues.join(" · ")}.`
    : "No active alert. Water, gas and drainage look normal for this manhole.";
  const vLvl: Lvl = offline ? "none" : m.status === "danger" ? "bad" : issues.length ? "watch" : "ok";

  const water = [{ label: "Water level (cm)", data: pts((x) => x.water_level_cm), borderColor: SERIES[0] },
    limitLine("Warning line", wl.warning, from, to, LIMIT_COLOR.warning), limitLine("Danger line", wl.danger, from, to, LIMIT_COLOR.danger)];
  const gas = Object.entries(GAS).map(([k, [lbl, col]]) => ({ label: lbl, data: pts((x) => x.gas_raw?.[k]), borderColor: col }));

  return (
    <>
      <div className="card verdict" style={{ borderLeft: `4px solid var(--${LVL_VAR[vLvl]})` }}>
        <div className="row" style={{ flexWrap: "nowrap" }}>
          <h1 style={{ margin: 0 }}>{m.id}</h1><Chip s={m.status} /><SimTag x={m} />
          <span className="spacer" />
          <a className="btn small no-print" href={`/tasks/?mh=${encodeURIComponent(m.id)}`}><Icon name="tasks" size={14} />Assign task</a>
          <button className="btn small ghost no-print" onClick={async () => toast(`CSV downloaded (${await exportCsv(api, id, Date.now() - range * HOUR, Date.now())} rows)`)}><Icon name="download" size={14} />CSV</button>
        </div>
        <div className="verdict-text">{verdict}</div>
        <div className="small muted">{m.name} · {m.area} · last reading {ago(r.ts)} · <span style={{ color: "var(--danger-fg)" }}>{SAFETY}</span></div>
      </div>

      <div className="mtiles">
        <Tile icon="drop" label="Water level" value={w == null ? "–" : Number(w).toFixed(0)} unit={w == null ? undefined : ` cm · ${pct}% full`} word={wWord} lvl={wLvl}
          note={`Warning ${wl.warning} cm · danger ${wl.danger} cm`}>
          <div className="bar" style={{ marginTop: 2 }}><span style={{ width: `${Math.min(100, pct ?? 0)}%`, background: `var(--${LVL_VAR[wLvl]})` }} /></div>
        </Tile>
        <Tile icon="gas" label="Gas" value={rising.length ? "Rising" : gLvl === "none" ? "–" : "Steady"} word={gWord} lvl={gLvl}
          note="Trend only, not ppm." />
        <Tile icon="gauge" label="Drainage" value={dOk ? (notDrained ? Math.round(ev.elapsed_since_peak_min) : Math.round(ev.recovery_min)) : "–"} unit={dOk ? " min" : undefined} word={dWord} lvl={dLvl}
          note={dOk ? `After last flow · usually ${Math.round(ev.usual_recovery_min)} min` : "Measured after the next flow"} />
        <Tile icon="manhole" label="Pipe health" value={sScore == null ? "–" : Math.round(sScore)} unit={sScore == null ? undefined : " / 100"} word={sWord} lvl={sLvl}
          note="Pipe condition, not worker safety." />
        <Tile icon="device" label="Sensor device" value={r.battery_v == null ? "–" : Number(r.battery_v).toFixed(2)} unit={r.battery_v == null ? undefined : " V"} word={devWord} lvl={devLvl}
          note={<>Signal {r.rssi_dbm ?? "–"} dBm · {m.device_id}</>} />
      </div>

      <div className="grid" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(260px, 1fr)" }}>
        <div className="card">
          <div className="card-head">
            <div className="tabs" role="tablist">
              <button className={chart === "water" ? "on" : ""} onClick={() => setChart("water")}>Water level</button>
              <button className={chart === "gas" ? "on" : ""} onClick={() => setChart("gas")}>Gas trend</button>
            </div>
            <span className="small muted">{chart === "water" ? "Should stay under the dashed lines" : "Watch for sudden jumps · raw, not ppm"}</span>
            <span className="spacer" />
            <div className="tabs no-print" aria-label="Time range">{[1, 6, 24, 48].map((h) => <button key={h} className={h === range ? "on" : ""} onClick={() => setRange(h)}>{h} h</button>)}</div>
          </div>
          {chart === "water" ? <>
            <Legend items={[["Water level", SERIES[0]], [`Warning line ${wl.warning} cm`, LIMIT_COLOR.warning, true], [`Danger line ${wl.danger} cm`, LIMIT_COLOR.danger, true]]} />
            <LineChart datasets={water} yTitle="cm" yMin={0} xMin={from} xMax={to} height={190} />
          </> : <>
            <Legend items={Object.values(GAS)} />
            <LineChart datasets={gas} yTitle="raw" xMin={from} xMax={to} height={190} />
          </>}
        </div>

        <div className="card" style={{ display: "flex", flexDirection: "column" }}>
          <h2>To do here</h2>
          <div className="panel-body" style={{ maxHeight: 250 }}>
            {openAl.map((a: any) => (
              <div key={a.id} className="attn"><Chip s={a.level} /><div className="what"><div className="small strong">{alertText(a)}</div><div className="sub2">{fmtT(a.created_at)} · {a.status}</div></div>
                {a.status === "open" && <AckButton id={a.id} />}</div>))}
            {sgl.map((s: any, i: number) => <div key={i} className="attn"><PrioChip p={s.priority} /><div className="what small">{s.text}</div></div>)}
            {openTk.map((t: any) => <div key={t.id} className="attn"><Chip s="info" label={t.status} /><div className="what small"><b>{TASK_TYPES[t.type] || t.type}</b> · {t.worker_id} · due {fmtT(t.due_at)}</div></div>)}
            {!openAl.length && !sgl.length && !openTk.length && <div className="empty"><Icon name="check" size={24} /><div>Nothing to do right now.</div></div>}
          </div>
          <details className="small" style={{ marginTop: "auto", paddingTop: 10 }}>
            <summary className="muted" style={{ cursor: "pointer" }}>All sensor values &amp; score details</summary>
            <div className="kv" style={{ marginTop: 8 }}>
              <div>MQ-136 / MQ-7 / MQ-4 raw</div><div><N v={r.gas_raw?.mq136} /> / <N v={r.gas_raw?.mq7} /> / <N v={r.gas_raw?.mq4} /></div>
              <div>Temp / humidity</div><div><N v={r.temp_c} d={1} /> °C / <N v={r.rh_pct} /> %</div>
              <div>Sensor to water</div><div><N v={r.water_distance_cm} d={1} /> cm (depth {m.depth_cm} cm)</div>
              <div>Flow</div><div>{(m.upstream || []).join(", ") || "start"} → {m.id} → {(m.downstream || []).join(", ") || "end"}</div>
              <div>Drainage score</div><div>{dOk ? `${Math.round(d.score)} / 100 (0 = normal, 100 = 3× slower)` : "–"}</div>
              <div>Reading time</div><div>{fmtT(r.ts)}</div>
            </div>
            <div style={{ marginTop: 8 }}><ShiView s={shi} /></div>
          </details>
        </div>
      </div>
    </>
  );
}

export default function Page() {
  return <Suspense fallback={<Loading />}><Profile /></Suspense>;
}
