"use client";
import { fmtT, SERIES } from "./ui";
// Reads the DRP/SHI scores contract (analytics/SCORES_CONTRACT.md).

export function DrpView({ d }: { d: any }) {
  const ev = d && d.latest_event;
  if (!d || d.status !== "ok" || !ev) {
    const msg = ({ no_event: "No rain or flow event yet, so there is no drain-down to measure.", insufficient_history: "Still learning this manhole's usual drain time." } as any)[d && d.status] || "Insufficient data.";
    return <><div className="score muted">—</div><p>{msg}</p></>;
  }
  const notDrained = ev.recovery_status === "not_recovered";
  const col = d.score > 60 ? "#dc3c3d" : d.score > 30 ? "#e0a000" : SERIES[0];
  return (
    <>
      <div className="score">{Math.round(d.score)}<span className="small muted"> / 100</span></div>
      <div className="bar"><span style={{ width: `${d.score}%`, background: col }} /></div>
      {notDrained ? (
        <p><b>Not drained yet.</b> {Math.round(ev.elapsed_since_peak_min)} min since the peak ({fmtT(ev.peak_at)}). Usually drains in {Math.round(ev.usual_recovery_min)} min{ev.recovery_ratio >= 1 ? `, so at least ${ev.recovery_ratio}× slower` : ""}.</p>
      ) : (
        <p>Last drain-down took <b>{Math.round(ev.recovery_min)} min</b>. Usual for this manhole: {Math.round(ev.usual_recovery_min)} min ({ev.recovery_ratio}×).</p>
      )}
      <p className="small muted">0 = drained as usual. 100 = 3× slower or more. Not a probability of blockage.</p>
    </>
  );
}

const NAMES: Record<string, string> = { water_abnormality: "Water-level abnormality", drainage_recovery: "Drainage recovery anomaly", overflow_risk: "Overflow risk", data_quality_penalty: "Data-quality penalty" };
export function ShiView({ s }: { s: any }) {
  if (!s || s.status === "insufficient_data" || s.score == null)
    return <><div className="score muted">—</div><p>Insufficient data. SHI is not shown when sensor data is poor.</p>{(s?.reasons || []).map((r: any, i: number) => <p key={i} className="small">{r.text}</p>)}</>;
  return (
    <>
      <div className="score">{s.score}<span className="small muted"> / 100{s.status === "partial" ? " (still learning drain times)" : ""}</span></div>
      <p className="small muted">Higher = better operating condition. Not about worker safety.</p>
      {Object.entries(s.components || {}).map(([k, v]: [string, any]) => (
        <div key={k}>
          <div className="small">{NAMES[k] || k} ({Math.round((s.weights?.[k] || 0) * 100)}%): {Math.round(v)}</div>
          <div className="bar" style={{ marginBottom: 5 }}><span style={{ width: `${v}%`, background: v > 60 ? "#dc3c3d" : v > 30 ? "#e0a000" : "#8a8f98" }} /></div>
        </div>
      ))}
      {(s.reasons || []).length > 0 && (<><div className="small strong" style={{ marginTop: 6 }}>Why</div>{s.reasons.map((r: any, i: number) => <div key={i} className="small">• {r.text}</div>)}</>)}
    </>
  );
}
