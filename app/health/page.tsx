"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";
import { usePoll } from "@/components/AppContext";
import { Chip, Loading, SimTag, mhHref } from "@/components/ui";
import { Ring } from "@/components/Scores";

// What pulls each manhole's Sewer Health Index down. Points lost = weight × factor value.
const FACT: [string, string, string][] = [
  ["water_abnormality", "Water level higher than usual", "#1469F4"],
  ["drainage_recovery", "Slow drain-down", "#7C3AED"],
  ["overflow_risk", "Close to overflowing", "#DC2626"],
  ["data_quality_penalty", "Missing / poor data", "#94A3B8"],
];
const band = (s: number | null) => (s == null ? "na" : s <= 40 ? "bad" : s <= 70 ? "watch" : "good");
const BAND_COL: Record<string, string> = { bad: "#DC2626", watch: "#D97706", good: "#16A34A", na: "#94A3B8" };
const BAND_WORD: Record<string, string> = { bad: "Poor: plan maintenance", watch: "Fair: keep watching", good: "Good", na: "Not enough data" };

function drainInfo(d: any) {
  const ev = d?.latest_event;
  if (!d || d.status !== "ok" || !ev) return null;
  const nd = ev.recovery_status === "not_recovered";
  return { now: Math.round(nd ? ev.elapsed_since_peak_min : ev.recovery_min), usual: Math.round(ev.usual_recovery_min), notDrained: nd, ratio: ev.recovery_ratio };
}

/** Priority map: pipe condition (SHI, up) against drainage slowdown (DRP, right). */
function PriorityMap({ rows, hover, setHover, open }: any) {
  const W = 520, H = 300, P = { l: 44, r: 14, t: 14, b: 38 };
  const x = (v: number) => P.l + (Math.min(100, Math.max(0, v)) / 100) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - Math.min(100, Math.max(0, v)) / 100) * (H - P.t - P.b);
  const pts = rows.filter((r: any) => r.shi?.score != null);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pmap" role="img" aria-label="Priority map: pipe health against drainage slowdown">
      <rect x={x(0)} y={y(100)} width={x(30) - x(0)} height={y(70) - y(100)} fill="rgba(22,163,74,.10)" />
      <rect x={x(30)} y={y(100)} width={x(100) - x(30)} height={y(70) - y(100)} fill="rgba(217,119,6,.08)" />
      <rect x={x(0)} y={y(70)} width={x(30) - x(0)} height={y(0) - y(70)} fill="rgba(217,119,6,.08)" />
      <rect x={x(30)} y={y(70)} width={x(100) - x(30)} height={y(0) - y(70)} fill="rgba(220,38,38,.10)" />
      <text x={x(29)} y={y(72)} className="pq ok" textAnchor="end">Healthy</text>
      <text x={x(98)} y={y(96)} className="pq warn" textAnchor="end">Draining slowly</text>
      <text x={x(2)} y={y(4)} className="pq warn">Pipe condition dropping</text>
      <text x={x(98)} y={y(4)} className="pq bad" textAnchor="end">Act first</text>
      {[0, 25, 50, 75, 100].map((v) => <g key={v}>
        <line x1={x(0)} x2={x(100)} y1={y(v)} y2={y(v)} className="pgrid" />
        <text x={P.l - 8} y={y(v) + 4} className="pax" textAnchor="end">{v}</text>
        <text x={x(v)} y={H - P.b + 16} className="pax" textAnchor="middle">{v}</text>
      </g>)}
      <text x={(P.l + W - P.r) / 2} y={H - 4} className="pax t" textAnchor="middle">Drainage slowdown (DRP) → slower</text>
      <text x={12} y={(P.t + H - P.b) / 2} className="pax t" textAnchor="middle" transform={`rotate(-90 12 ${(P.t + H - P.b) / 2})`}>Pipe health (SHI) → better</text>
      {pts.map((r: any) => {
        const cx = x(r.drp?.score ?? 0), cy = y(r.shi.score), on = hover === r.m.id;
        return (
          <g key={r.m.id} className="pdot" onMouseEnter={() => setHover(r.m.id)} onMouseLeave={() => setHover(null)} onClick={() => open(r.m.id)}>
            <circle cx={cx} cy={cy} r={on ? 11 : 8} fill={BAND_COL[band(r.shi.score)]} stroke="var(--surface)" strokeWidth="2.5" />
            <text x={cx + 13} y={cy + 4} className={"plbl" + (on ? " on" : "")}>{r.m.id.replace("MH-", "")}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Health() {
  const router = useRouter();
  const [hover, setHover] = useState<string | null>(null);
  const { data, error } = usePoll(async (api) => {
    const mh = await api.get("/manholes");
    const sc = await Promise.all(mh.map((m: any) => api.get(`/manholes/${encodeURIComponent(m.id)}/scores`)));
    return { mh, sc };
  });
  const rows = data ? data.mh.map((m: any, i: number) => ({ m, drp: data.sc[i].drp, shi: data.sc[i].shi }))
    .sort((a: any, b: any) => (a.shi?.score ?? 999) - (b.shi?.score ?? 999)) : [];
  const scored = rows.filter((r: any) => r.shi?.score != null);
  const avg = scored.length ? Math.round(scored.reduce((s: number, r: any) => s + r.shi.score, 0) / scored.length) : null;
  const needs = rows.filter((r: any) => (r.shi?.score != null && r.shi.score <= 70) || (r.drp?.score ?? 0) > 30).length;
  const slowest = rows.map((r: any) => ({ id: r.m.id, d: drainInfo(r.drp) })).filter((r: any) => r.d).sort((a: any, b: any) => b.d.ratio - a.d.ratio)[0];
  const open = (id: string) => router.push(mhHref(id));

  if (!data) return <Loading error={error} />;
  return (
    <>
      <div className="hx-kpis">
        <div className="hx-kpi"><Ring v={avg ?? 0} size={58} /><div><span>Network pipe health</span><b>{avg ?? "–"}<small>/100 average SHI</small></b></div></div>
        <div className={"hx-kpi" + (needs ? " warn" : "")}><span className="hx-ic"><Icon name="tasks" size={22} /></span><div><span>Need maintenance attention</span><b>{needs}<small> of {rows.length} manholes</small></b></div></div>
        <div className="hx-kpi"><span className="hx-ic"><Icon name="drop" size={22} /></span><div><span>Slowest drain-down{slowest ? ` · ${slowest.id}` : ""}</span><b>{slowest ? <>{slowest.d.ratio}×<small> usual time</small></> : "–"}</b></div></div>
        <div className="hx-kpi"><span className="hx-ic"><Icon name="check" size={22} /></span><div><span>Healthy</span><b>{rows.filter((r: any) => band(r.shi?.score ?? null) === "good" && (r.drp?.score ?? 0) <= 30).length}<small> manholes</small></b></div></div>
      </div>

      <div className="hx-top">
        <div className="card">
          <div className="card-head"><h2>Priority map</h2><span className="small muted">each dot is a manhole · click to open</span></div>
          <PriorityMap rows={rows} hover={hover} setHover={setHover} open={open} />
        </div>
        <div className="card hx-explain">
          <h2>How to read it</h2>
          <div className="hx-q"><i style={{ background: "#16A34A" }} /><div><b>Healthy</b><span>Good pipe condition, drains at its usual speed.</span></div></div>
          <div className="hx-q"><i style={{ background: "#D97706" }} /><div><b>Draining slowly</b><span>Takes longer than usual to empty after rain: possible silt or partial blockage.</span></div></div>
          <div className="hx-q"><i style={{ background: "#D97706" }} /><div><b>Pipe condition dropping</b><span>Higher water than usual, overflow risk or missing data.</span></div></div>
          <div className="hx-q"><i style={{ background: "#DC2626" }} /><div><b>Act first</b><span>Both: schedule cleaning or inspection.</span></div></div>
          <p className="small muted" style={{ margin: "auto 0 0" }}>Scores describe pipes and drains, not worker safety. Computed from the real node readings; needs days of data before it means much.</p>
        </div>
      </div>

      <div className="hx-cards">
        {rows.map(({ m, drp, shi }: any, i: number) => {
          const s = shi?.score ?? null, b = band(s), d = drainInfo(drp);
          const lost = FACT.map(([k, l, c]) => ({ k, l, c, v: ((shi?.weights?.[k] || 0) * (shi?.components?.[k] || 0)) }));
          const totalLost = lost.reduce((a, x) => a + x.v, 0);
          const maxMin = d ? Math.max(d.now, d.usual) * 1.15 : 1;
          return (
            <div key={m.id} className={"card hx-card" + (hover === m.id ? " hl" : "")} onMouseEnter={() => setHover(m.id)} onMouseLeave={() => setHover(null)} onClick={() => open(m.id)}>
              <div className="hx-card-head">
                <span className="hx-rank">#{i + 1}</span>
                <div style={{ minWidth: 0 }}><div className="nowrap"><b className="mono">{m.id}</b> <SimTag x={m} /></div><div className="small muted">{m.name}</div></div>
                <span className="spacer" />{m.status !== "no_alert" && <Chip s={m.status} />}
              </div>
              <div className="hx-score">
                {s == null ? <div className="muted small">Not enough data</div> : <Ring v={s} size={74} />}
                <div><div className="hx-word" style={{ color: BAND_COL[b] }}>{BAND_WORD[b]}</div><div className="small muted">Sewer Health Index</div></div>
              </div>
              <div className="hx-sec">Drain-down after last flow</div>
              {d ? <div className="hx-drain">
                <div><span>This time</span><span className="hx-bar"><i style={{ width: `${(d.now / maxMin) * 100}%`, background: d.notDrained || d.ratio >= 1.5 ? "#DC2626" : d.ratio > 1.2 ? "#D97706" : "var(--teal-700)" }} /></span><b>{d.now} min{d.notDrained ? "+" : ""}</b></div>
                <div><span>Usual</span><span className="hx-bar"><i style={{ width: `${(d.usual / maxMin) * 100}%`, background: "var(--text2)", opacity: .45 }} /></span><b>{d.usual} min</b></div>
              </div> : <div className="small muted">{drp?.status === "insufficient_history" ? "Still learning this manhole's usual time" : "No flow event yet"}</div>}
              <div className="hx-sec">What lowers the score {s != null && <span className="muted">−{Math.round(totalLost)} pts</span>}</div>
              {s != null ? <>
                <div className="hx-stack">{lost.filter((x) => x.v > 0.5).map((x) => <i key={x.k} title={`${x.l}: −${Math.round(x.v)}`} style={{ width: `${Math.max(4, (x.v / Math.max(totalLost, 10)) * 100)}%`, background: x.c }} />)}</div>
                <div className="hx-reason">{totalLost < 3 ? <><Icon name="check" size={13} />Nothing significant</> : <><Icon name="info" size={13} />{(shi.reasons || [])[0]?.text || lost.sort((a, c) => c.v - a.v)[0].l}</>}</div>
              </> : <div className="small muted">{(shi?.reasons || [])[0]?.text}</div>}
            </div>
          );
        })}
      </div>
      <div className="hx-legend small muted">{FACT.map(([k, l, c]) => <span key={k}><i style={{ background: c }} />{l}</span>)}
        <details><summary>How are these calculated?</summary>
          <p><b>DRP</b> = 100 × clamp((R − 1) / (R<sub>critical</sub> − 1), 0, 1), R = this drain-down time ÷ usual. <b>SHI</b> = 100 − (0.35·W + 0.30·D + 0.20·O + 0.15·Q). Not a probability of blockage.</p>
        </details>
      </div>
    </>
  );
}
