"use client";
import Icon from "@/components/Icon";
import { useEffect, useState } from "react";
import { useApp, usePoll } from "@/components/AppContext";
import { Legend, SimTag, SERIES, TASK_TYPES, fmtT } from "@/components/ui";
import LineChart, { limitLine } from "@/components/LineChart";
import { HOUR, isoAt, waterLim } from "@/lib/helpers";

const localInput = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const ROWS: [string, string, number][] = [
  ["Average water level (cm)", "water_level_avg_cm", -1], ["Peak water level (cm)", "water_level_peak_cm", -1], ["Minutes above warning level", "minutes_above_warning", -1],
  ["Flow events seen", "recovery_events", 0], ["Average recovery time (min)", "recovery_min_avg", -1], ["Events that did not recover", "recovery_not_achieved", -1],
  ["MQ-136 average (raw)", "mq136_avg_raw", -1], ["MQ-7 average (raw)", "mq7_avg_raw", -1], ["MQ-4 average (raw)", "mq4_avg_raw", -1],
];

export default function Compare() {
  const { api, limits } = useApp();
  const base = usePoll(async (a) => ({ mh: await a.get("/manholes"), tk: await a.get("/tasks") }), [], { live: false });
  const done = (base.data?.tk || []).filter((t: any) => t.status === "done" && t.done_at);
  const [taskId, setTaskId] = useState("");
  const [mh, setMh] = useState("");
  const [at, setAt] = useState(localInput(new Date(Date.now() - 12 * HOUR).toISOString()));
  const [win, setWin] = useState(12);
  const [res, setRes] = useState<any>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!base.data) return;
    if (done[0] && !taskId) { setTaskId(done[0].id); setMh(done[0].manhole_id); setAt(localInput(done[0].done_at)); }
    else if (!mh) setMh(base.data.mh[0]?.id || "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base.data]);

  function pickTask(id: string) {
    setTaskId(id);
    const t = done.find((x: any) => x.id === id);
    if (t) { setMh(t.manhole_id); setAt(localInput(t.done_at)); }
  }
  async function run() {
    try {
      setErr(null);
      const t = new Date(at).getTime(), w = win * HOUR, end = Math.min(t + w, Date.now());
      const iv = (a: number, b: number) => encodeURIComponent(isoAt(a) + "/" + isoAt(b));
      const [c, rd] = await Promise.all([
        api.get(`/compare?manhole_id=${encodeURIComponent(mh)}&before=${iv(t - w, t)}&after=${iv(t, end)}`),
        api.get(`/manholes/${encodeURIComponent(mh)}/readings?from=${isoAt(t - w)}&to=${isoAt(end)}`),
      ]);
      const depth = base.data.mh.find((m: any) => m.id === mh)?.depth_cm || 150;
      setRes({ c, rd, t, w, end, depth, mh });
    } catch (e: any) { setErr(e.message); }
  }
  useEffect(() => { if (mh && base.data && !res) run(); /* first look */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mh, base.data]);

  const arrow = (b: any, a: any, good: number) => {
    if (b == null || a == null || good === 0 || a === b) return null;
    const better = (a - b) * good > 0;
    return <span className="nowrap" style={{ color: better ? "var(--ok-fg)" : "var(--danger-fg)" }}>{a < b ? "▼ lower" : "▲ higher"}</span>;
  };
  return (
    <>
      <p className="hint"><Icon name="info" size={14} />Did cleaning help? Compare one manhole before and after a finished task.</p>
      <div className="card row no-print small" style={{ marginBottom: 14, padding: "10px 16px" }}>
        Task <select value={taskId} onChange={(e) => pickTask(e.target.value)}><option value="">Custom time…</option>
          {done.map((t: any) => <option key={t.id} value={t.id}>{t.id} · {TASK_TYPES[t.type] || t.type} at {t.manhole_id} · {fmtT(t.done_at)}</option>)}</select>
        Manhole <select value={mh} onChange={(e) => setMh(e.target.value)}>{(base.data?.mh || []).map((m: any) => <option key={m.id}>{m.id}</option>)}</select>
        Time <input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
        Window <select value={win} onChange={(e) => setWin(Number(e.target.value))}><option value={2}>2 h each side</option><option value={6}>6 h each side</option><option value={12}>12 h each side</option><option value={24}>24 h each side</option></select>
        <button className="btn" onClick={run}>Compare</button>
      </div>
      {err && <div className="card"><p>{err}</p></div>}
      <div className="grid g2" style={{ gridTemplateColumns: "minmax(0, 2fr) minmax(0, 3fr)" }}>
        <div className="card"><h2>Summary</h2>
          {!res ? <p className="muted">Pick a task and press Compare.</p> : <>
            <p className="small">{res.mh} <SimTag x={res.rd} /> · maintenance at {fmtT(isoAt(res.t))}</p>
            <table className="dense"><thead><tr><th></th><th className="num-cell">Before</th><th className="num-cell">After</th><th></th></tr></thead>
              <tbody>{ROWS.map(([l, k, g]) => <tr key={k}><td>{l}</td><td className="num-cell">{res.c.before[k] ?? "-"}</td><td className="num-cell">{res.c.after[k] ?? "-"}</td><td className="small">{arrow(res.c.before[k], res.c.after[k], g)}</td></tr>)}</tbody></table>
            <p className="small muted">Weather and flow differ between the two windows, so treat this as a first look, not proof.</p>
          </>}
        </div>
        <div className="card"><h2>Water level around the maintenance</h2>
          <Legend items={[["Water level", SERIES[0]], ["Warning limit", "#D97706", true]]} />
          {res && <LineChart height={320} yTitle="cm" yMin={0} xMin={res.t - res.w} xMax={res.end} markers={[{ t: res.t, label: "maintenance" }]}
            datasets={[{ label: "Water level (cm)", data: res.rd.readings.map((r: any) => ({ x: Date.parse(r.ts), y: r.water_level_cm })), borderColor: SERIES[0] },
              limitLine("Warning limit", waterLim(limits, res.depth).warning, res.t - res.w, res.end, "#D97706")]} />}
        </div>
      </div>
    </>
  );
}
