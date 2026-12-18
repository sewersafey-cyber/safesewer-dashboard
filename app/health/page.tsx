"use client";
import Icon from "@/components/Icon";
import { usePoll } from "@/components/AppContext";
import { Chip, Loading, mhHref } from "@/components/ui";
import { Ring } from "@/components/Scores";
import { useRouter } from "next/navigation";

export default function Health() {
  const router = useRouter();
  const { data, error } = usePoll(async (api) => {
    const mh = await api.get("/manholes");
    const sc = await Promise.all(mh.map((m: any) => api.get(`/manholes/${encodeURIComponent(m.id)}/scores`)));
    return { mh, sc };
  });
  const rows = data ? data.mh.map((m: any, i: number) => ({ m, drp: data.sc[i].drp, shi: data.sc[i].shi }))
    .sort((a: any, b: any) => (a.shi?.score ?? 999) - (b.shi?.score ?? 999)) : [];
  const drpText = (d: any) => {
    const ev = d && d.latest_event;
    if (!d || d.status !== "ok" || !ev) return d?.status === "no_event" ? "No flow event yet" : d?.status === "insufficient_history" ? "Still learning" : "Insufficient data";
    return ev.recovery_status === "not_recovered" ? `Not drained yet (${Math.round(ev.elapsed_since_peak_min)} min, usual ${Math.round(ev.usual_recovery_min)})`
      : `${Math.round(ev.recovery_min)} min vs usual ${Math.round(ev.usual_recovery_min)} min (${ev.recovery_ratio}×)`;
  };
  return (
    <>
      <p className="hint"><Icon name="info" size={14} />SHI = pipe / drain condition (higher is better), NOT worker safety. DRP = how much slower than usual the manhole drained (0 = normal). Illustrative scores from simulated data.</p>
      {!data ? <Loading error={error} /> : (
        <div className="card">
          <div className="card-head"><h2>Maintenance priority</h2><span className="small muted">worst pipe condition first · click a row for details</span></div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Manhole</th><th>Alert state</th><th>SHI</th><th style={{ width: "18%" }}>DRP</th><th>Last drain-down</th><th>Main reason</th></tr></thead>
              <tbody>{rows.map(({ m, drp, shi }: any, i: number) => (
                <tr key={m.id} className="clickable" onClick={() => router.push(mhHref(m.id))}>
                  <td className="muted">{i + 1}</td>
                  <td><b className="mono">{m.id}</b><div className="small muted">{m.name}</div></td>
                  <td><Chip s={m.status} /></td>
                  <td>{shi?.score == null ? <span className="small muted">Insufficient data</span> : <div className="row" style={{ flexWrap: "nowrap" }}><Ring v={shi.score} size={44} /></div>}</td>
                  <td>{drp?.status === "ok" ? <><div className="small"><b>{Math.round(drp.score)}</b> / 100</div><div className="bar"><span style={{ width: `${drp.score}%`, background: drp.score > 60 ? "var(--danger)" : drp.score > 30 ? "var(--warning)" : "var(--teal-700)" }} /></div></> : <span className="small muted">–</span>}</td>
                  <td className="small">{drpText(drp)}</td>
                  <td className="small">{(shi?.reasons || [])[0]?.text || <span className="muted">No issue found</span>}</td>
                </tr>))}</tbody>
            </table>
          </div>
          <details style={{ marginTop: 12 }} className="small muted">
            <summary style={{ cursor: "pointer" }}>How are these calculated?</summary>
            <p><b>DRP</b> = 100 × clamp((R − 1) / (R<sub>critical</sub> − 1), 0, 1), where R = this recovery time ÷ the manhole&apos;s usual recovery time. <b>SHI</b> = 100 − (0.35·W + 0.30·D + 0.20·O + 0.15·Q): water-level abnormality, drainage recovery anomaly, overflow risk, data-quality penalty. Not a probability of blockage.</p>
          </details>
        </div>
      )}
    </>
  );
}
