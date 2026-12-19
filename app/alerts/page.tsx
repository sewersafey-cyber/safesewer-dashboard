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
  const LR: Record<string, number> = { danger: 0, warning: 1, info: 2 }, SR: Record<string, number> = { open: 0, acknowledged: 1, closed: 2 };
  const sorted = (data || []).slice().sort((a: any, b: any) => (SR[a.status] ?? 3) - (SR[b.status] ?? 3) || (LR[a.level] ?? 3) - (LR[b.level] ?? 3) || Date.parse(b.created_at) - Date.parse(a.created_at));
  const openDanger = (data || []).some((a: any) => a.status !== "closed" && a.level === "danger");

  return (
    <>
      <PageHead title="Alert centre" sub="Acknowledge = you have seen it. An alert closes by itself only when the sensor condition clears." />
      <div className="row no-print" style={{ marginBottom: 12 }}>
        {openDanger && <div className="nt-warn" style={{ marginRight: 8 }}><Icon name="danger" size={16} />{SAFETY}</div>}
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

        {!data ? <Loading error={error} /> : sorted.length ? (
          <div className="card" style={{ padding: 0 }}>
            <div className="al-head"><span>Alert</span><span>Manhole</span><span>Raised</span><span>Duration</span><span>State</span><span /></div>
            {sorted.map((a: any) => {
              const end = a.condition_cleared_at ? Date.parse(a.condition_cleared_at) : Date.now();
              const mins = Math.max(1, Math.round((end - Date.parse(a.created_at)) / 60000));
              const dur = mins < 60 ? `${mins} min` : mins < 1440 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${Math.floor(mins / 1440)} d`;
              return (
                <div key={a.id} className={"al-row " + a.level + (a.status === "closed" ? " done" : "")}>
                  <span className="al-what"><Chip s={a.level} /><span><b>{alertText(a)}</b>{a.detail && <span className="small muted"> · {a.detail}</span>}</span></span>
                  <span><Link href={mhHref(a.manhole_id)} className="mono"><b>{a.manhole_id}</b></Link></span>
                  <span className="small" title={fmtT(a.created_at)}>{ago(a.created_at)}</span>
                  <span className="small">{a.condition_cleared_at ? dur : <b style={{ color: a.level === "danger" ? "var(--danger-fg)" : undefined }}>{dur}, ongoing</b>}</span>
                  <span className="small">{a.status === "closed" ? <span className="muted">Cleared</span> : a.status === "acknowledged" ? <span>Seen{a.acknowledged_by ? ` by ${a.acknowledged_by}` : ""}</span> : <b>New</b>} <SimTag x={a} /></span>
                  <span className="al-act">{a.status === "open" && <AckButton id={a.id} />}<Link href={mhHref(a.manhole_id)} className="btn small ghost" aria-label={"Open " + a.manhole_id}>Open</Link></span>
                </div>
              );
            })}
          </div>
        ) : <div className="card"><Empty text="No alerts match. This does not mean any manhole is safe to enter." /></div>}
      </div>
    </>
  );
}
