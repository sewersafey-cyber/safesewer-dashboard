"use client";
import { useState } from "react";
import Link from "next/link";
import { usePoll } from "@/components/AppContext";
import { Chip, SimTag, ago, fmtT, alertText, Loading, Empty, PageHead, mhHref, SAFETY } from "@/components/ui";
import AckButton from "@/components/AckButton";
import Icon from "@/components/Icon";

const TABS: [string, string][] = [["open", "Open"], ["acknowledged", "Acknowledged"], ["closed", "Closed"], ["", "All"]];

export default function Alerts() {
  const [status, setStatus] = useState("open");
  const [mh, setMh] = useState("");
  const list = usePoll((api) => api.get("/manholes"), [], { live: false });
  const em = usePoll((api) => api.get("/emergencies").catch(() => []));
  const { data, error } = usePoll((api) => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (mh) q.set("manhole_id", mh);
    return api.get("/alerts?" + q);
  }, [status, mh]);
  const sos = (em.data || []).filter((e: any) => e.status === "open" && (!mh || e.manhole_id === mh));
  const sorted = (data || []).slice().sort((a: any, b: any) => (a.level === "danger" ? 0 : 1) - (b.level === "danger" ? 0 : 1) || Date.parse(b.created_at) - Date.parse(a.created_at));

  return (
    <>
      <PageHead title="Alert centre" sub="Alerts come from fixed limits set by the team, not learned. Acknowledging records that someone has seen it; the alert closes only when the server sees the condition clear." />
      <div className="row no-print" style={{ marginBottom: 20 }}>
        <div className="tabs" role="tablist">
          {TABS.map(([v, l]) => <button key={l} role="tab" aria-selected={status === v} className={status === v ? "on" : ""} onClick={() => setStatus(v)}>{l}</button>)}
        </div>
        <span className="spacer" />
        <label className="row small muted">Manhole
          <select value={mh} onChange={(e) => setMh(e.target.value)}><option value="">All manholes</option>{(list.data || []).map((m: any) => <option key={m.id}>{m.id}</option>)}</select>
        </label>
      </div>

      <div className="stack">
        {(status === "open" || status === "") && sos.map((e: any) => (
          <div key={e.id} className="sos-card" role="alert">
            <Icon name="sos" size={28} style={{ color: "var(--danger)" }} />
            <div style={{ flex: 1 }}>
              <div className="t">SOS · Emergency from {e.worker_id} <SimTag x={e} /></div>
              <div className="small">Near {e.manhole_id || "unknown manhole"} · {fmtT(e.ts)} ({ago(e.ts)}){e.lat != null ? ` · GPS ${Number(e.lat).toFixed(4)}, ${Number(e.lon).toFixed(4)}` : " · no GPS"}</div>
              <div className="small" style={{ color: "var(--danger-fg)", marginTop: 4 }}>{SAFETY}</div>
            </div>
            <Link href="/tasks/#sos" className="btn danger">Open SOS log</Link>
          </div>
        ))}

        {!data ? <Loading error={error} /> : sorted.length ? sorted.map((a: any) => (
          <div key={a.id} className={"alert-card " + a.level}>
            <div className="body">
              <div className="row" style={{ marginBottom: 4 }}><Chip s={a.level} /><Chip s={a.status} />{a.acknowledged_by && <span className="small muted">by {a.acknowledged_by}</span>}<SimTag x={a} /></div>
              <div className="t">{alertText(a)}</div>
              <div className="meta"><Link href={mhHref(a.manhole_id)}><b>{a.manhole_id}</b></Link> · raised {fmtT(a.created_at)} ({ago(a.created_at)}) · {a.id}</div>
              {a.detail && <div className="meta">{a.detail}</div>}
              {a.condition_cleared_at && <div className="meta">Condition cleared {fmtT(a.condition_cleared_at)}</div>}
              <div className="safe-line">{a.safety || SAFETY}</div>
            </div>
            <div className="actions">
              {a.status === "open" && <AckButton id={a.id} />}
              <Link href={mhHref(a.manhole_id)} className="btn small ghost">Open manhole</Link>
            </div>
          </div>
        )) : <div className="card"><Empty text="No alerts match. This does not mean any manhole is safe to enter." /></div>}
      </div>
    </>
  );
}
