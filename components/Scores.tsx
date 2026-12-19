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
  const col = d.score > 60 ? "#DC2626" : d.score > 30 ? "#D97706" : SERIES[0];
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
      <div className="gauge">
        <Ring v={s.score} />
        <div><div className="small strong">Sewer Health Index, 0 to 100</div>
          <div className="small muted">Higher = better pipe / drain condition. Not about worker safety.{s.status === "partial" ? " Still learning drain times." : ""}</div></div>
      </div>
      {Object.entries(s.components || {}).map(([k, v]: [string, any]) => (
        <div key={k}>
          <div className="small">{NAMES[k] || k} ({Math.round((s.weights?.[k] || 0) * 100)}%): {Math.round(v)}</div>
          <div className="bar" style={{ marginBottom: 5 }}><span style={{ width: `${v}%`, background: v > 60 ? "#DC2626" : v > 30 ? "#D97706" : "#64748B" }} /></div>
        </div>
      ))}
      {(s.reasons || []).length > 0 && (<><div className="small strong" style={{ marginTop: 6 }}>Why</div>{s.reasons.map((r: any, i: number) => <div key={i} className="small">• {r.text}</div>)}</>)}
    </>
  );
}

/** SHI ring gauge: 0-40 red, 41-70 amber, 71-100 green (pipe condition only). */
export function Ring({ v, size = 88 }: { v: number; size?: number }) {
  const r = 36, c = 2 * Math.PI * r, col = v <= 40 ? "#DC2626" : v <= 70 ? "#D97706" : "#16A34A";
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" role="img" aria-label={`SHI ${v} of 100`} style={{ flex: "none" }}>
      <circle cx="44" cy="44" r={r} fill="none" stroke="var(--line)" strokeWidth="9" />
      <circle cx="44" cy="44" r={r} fill="none" stroke={col} strokeWidth="9" strokeLinecap="round"
        strokeDasharray={`${(Math.max(0, Math.min(100, v)) / 100) * c} ${c}`} transform="rotate(-90 44 44)" />
      <text x="44" y="50" textAnchor="middle" fontSize="20" fontWeight="700" fill="var(--ink)" style={{ fontFamily: "var(--font-head)" }}>{Math.round(v)}</text>
    </svg>
  );
}
