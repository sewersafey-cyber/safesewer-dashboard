"use client";
import { useState } from "react";
import { usePoll } from "@/components/AppContext";
import { Chip, SimTag, ago, fmtT, alertText, Loading, MhLink, SAFETY } from "@/components/ui";
import AckButton from "@/components/AckButton";

export default function Alerts() {
  const [status, setStatus] = useState("open");
  const [mh, setMh] = useState("");
  const list = usePoll((api) => api.get("/manholes"), [], { live: false });
  const { data, error } = usePoll((api) => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (mh) q.set("manhole_id", mh);
    return api.get("/alerts?" + q);
  }, [status, mh]);
  return (
    <>
      <h1>Alert centre</h1>
      <p className="sub">Alerts come from fixed limits set by the team. Every alert ends with: “{SAFETY}”</p>
      <div className="card">
        <div className="row no-print" style={{ marginBottom: 10 }}>
          Status <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="open">Open</option><option value="acknowledged">Acknowledged</option><option value="closed">Closed</option><option value="">All</option></select>
          Manhole <select value={mh} onChange={(e) => setMh(e.target.value)}><option value="">All</option>{(list.data || []).map((m: any) => <option key={m.id}>{m.id}</option>)}</select>
        </div>
        {!data ? <Loading error={error} /> : data.length ? (
          <table>
            <thead><tr><th>ID</th><th>Raised</th><th>Manhole</th><th>Level</th><th>What happened</th><th>Status</th><th></th></tr></thead>
            <tbody>{data.map((a: any) => (
              <tr key={a.id}>
                <td className="small">{a.id} <SimTag x={a} /></td>
                <td className="small">{fmtT(a.created_at)}<br /><span className="muted">{ago(a.created_at)}</span></td>
                <td><MhLink id={a.manhole_id} /></td><td><Chip s={a.level} /></td>
                <td>{alertText(a)}{a.detail && <div className="small muted">{a.detail}</div>}<div className="small muted">{a.safety || SAFETY}</div>
                  {a.condition_cleared_at && <div className="small muted">Condition cleared {fmtT(a.condition_cleared_at)}</div>}</td>
                <td><Chip s={a.status} />{a.acknowledged_by && <div className="small muted">by {a.acknowledged_by}</div>}</td>
                <td>{a.status === "open" && <AckButton id={a.id} />}</td>
              </tr>))}</tbody>
          </table>
        ) : <p className="muted">No alerts match. This does not mean any manhole is safe to enter.</p>}
      </div>
    </>
  );
}
