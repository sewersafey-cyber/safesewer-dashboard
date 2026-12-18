"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, SimTag, fmtT, ago, Loading, Empty, PageHead, TASK_TYPES, mhHref, SAFETY } from "@/components/ui";
import Icon from "@/components/Icon";
import { HOUR } from "@/lib/helpers";

const LANG: Record<string, string> = { en: "English", hi: "Hindi", mr: "Marathi" };
const localInput = (ms: number) => { const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const COLS: [string, string, string][] = [
  ["assigned", "Assigned", "Waiting for the cleaner to accept"],
  ["accepted", "Accepted", "Cleaner is on the way"],
  ["checked_in", "Checked in (QR)", "Arrived at the lid. Not permission to enter"],
  ["done", "Finished", "Cleaner tapped Work finished"],
];

export default function Tasks() {
  const { api, refresh, toast } = useApp();
  const base = usePoll(async (a) => ({ mh: await a.get("/manholes"), workers: await a.get("/workers").catch(() => []) }), [], { live: false });
  const { data, error } = usePoll(async (a) => {
    const [tk, em, ci, al] = await Promise.all([
      a.get("/tasks"), a.get("/emergencies").catch(() => []), a.get("/checkins").catch(() => []), a.get("/alerts?status=open").catch(() => []),
    ]);
    return { tk, em, ci, al };
  });
  const [show, setShow] = useState(false);
  const [f, setF] = useState({ manhole_id: "", type: "cleaning", worker_id: "", due: localInput(Date.now() + 4 * HOUR), note: "" });
  useEffect(() => {
    if (base.data) setF((x) => ({ ...x, manhole_id: x.manhole_id || base.data.mh[0]?.id || "", worker_id: x.worker_id || base.data.workers[0]?.id || "" }));
  }, [base.data]);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  async function add() {
    await api.post("/tasks", { manhole_id: f.manhole_id, type: f.type, worker_id: f.worker_id, due_at: new Date(f.due).toISOString(), note: f.note });
    setF({ ...f, note: "" }); setShow(false); toast("Task assigned. The cleaner sees it in the mobile app."); refresh();
  }
  async function resolve(id: any) { await api.post(`/emergencies/${id}/resolve`, {}); toast("SOS marked handled and logged"); refresh(); }

  const workers = base.data?.workers || [];
  const wName = (id: string) => workers.find((w: any) => w.id === id)?.name || id || "Not assigned";
  const col = (t: any) => t.status === "done" ? "done" : (data?.ci || []).some((c: any) => c.task_id === t.id) ? "checked_in" : t.status;
  const dangerAt = (mh: string) => (data?.al || []).some((a: any) => a.manhole_id === mh && a.level === "danger");

  return (
    <>
      <PageHead title="Tasks & workers" sub="Assign work to cleaners. A task or a QR check-in never means entry is allowed.">
        <button className="btn" onClick={() => setShow(!show)}><Icon name="plus" size={16} />{show ? "Close form" : "New task"}</button>
      </PageHead>

      {show && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card-head"><h2>New task</h2></div>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 16 }}>
            <label className="field">Manhole<select value={f.manhole_id} onChange={set("manhole_id")}>{(base.data?.mh || []).map((m: any) => <option key={m.id}>{m.id}</option>)}</select></label>
            <label className="field">Type<select value={f.type} onChange={set("type")}>{Object.entries(TASK_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="field">Worker<select value={f.worker_id} onChange={set("worker_id")}>{workers.map((w: any) => <option key={w.id} value={w.id}>{w.name} ({w.id}, {w.lang})</option>)}</select></label>
            <label className="field">Due<input type="datetime-local" value={f.due} onChange={set("due")} /></label>
            <label className="field" style={{ gridColumn: "1 / -1" }}>Note<textarea rows={2} value={f.note} onChange={set("note")} /></label>
          </div>
          {dangerAt(f.manhole_id) && <div className="note" style={{ marginTop: 16, marginBottom: 0, background: "var(--danger-bg)", borderLeftColor: "var(--danger)" }}>{f.manhole_id} has an open DANGER alert. The cleaner will see it. {SAFETY}</div>}
          <div className="row" style={{ marginTop: 16, justifyContent: "flex-end" }}>
            <button className="btn ghost" onClick={() => setShow(false)}>Cancel</button>
            <button className="btn" onClick={add} disabled={!f.manhole_id || !f.worker_id}>Assign task</button>
          </div>
        </div>
      )}

      {!data ? <Loading error={error} /> : (
        <div className="kanban" style={{ marginBottom: 14 }}>
          {COLS.map(([key, label, hint]) => {
            const items = data.tk.filter((t: any) => col(t) === key);
            return (
              <div key={key} className="kan-col">
                <h3>{label}<span className="c">{items.length}</span></h3>
                <div className="small muted" style={{ margin: "-6px 4px 12px" }}>{hint}</div>
                {items.map((t: any) => (
                  <div key={t.id} className="kan-card">
                    <div className="t">{TASK_TYPES[t.type] || t.type} · <Link href={mhHref(t.manhole_id)}>{t.manhole_id}</Link></div>
                    <div className="small muted">{wName(t.worker_id)} · {t.status === "done" ? `done ${fmtT(t.done_at)}` : `due ${fmtT(t.due_at)}`}</div>
                    {t.note && <div className="small">{t.note}</div>}
                    {key !== "done" && dangerAt(t.manhole_id) && <div className="warn"><Icon name="danger" size={14} />WAIT: DANGER ALERT OPEN</div>}
                    <div className="small muted">{t.id}</div>
                  </div>
                ))}
                {!items.length && <div className="small muted" style={{ textAlign: "center", padding: "16px 0" }}>Nothing here</div>}
              </div>
            );
          })}
        </div>
      )}

      <div className="grid g2" style={{ gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)" }}>
        <div className="card" id="sos">
          <div className="card-head"><Icon name="sos" size={18} style={{ color: "var(--danger)" }} /><h2>Emergency (SOS) log</h2></div>
          {data?.em?.length ? (
            <div className="table-wrap"><table><thead><tr><th>Time</th><th>Worker</th><th>Near</th><th>Status</th><th></th></tr></thead>
              <tbody>{data.em.map((e: any) => (
                <tr key={e.id} style={e.status === "open" ? { background: "var(--danger-bg)" } : undefined}>
                  <td className="small" style={{ whiteSpace: "nowrap" }}>{fmtT(e.ts)}<br /><span className="muted">{ago(e.ts)}</span></td>
                  <td>{wName(e.worker_id)} <SimTag x={e} /></td><td style={{ whiteSpace: "nowrap" }}>{e.manhole_id || "-"}</td>
                  <td>{e.status === "open" ? <Chip s="danger" label="Open" /> : <Chip s="closed" label="Handled" />}</td>
                  <td>{e.status === "open" && <button className="btn small danger" onClick={() => resolve(e.id)}>Mark handled</button>}</td>
                </tr>))}</tbody></table></div>
          ) : <Empty text="No SOS received." />}
          <p className="small muted" style={{ marginBottom: 0 }}>The cleaner app also offers direct Call / SMS to the supervisor, which works without internet.</p>
        </div>
        <div className="card">
          <div className="card-head"><Icon name="users" size={18} /><h2>Workers</h2></div>
          {workers.length ? (
            <div className="table-wrap"><table><thead><tr><th>ID</th><th>Name</th><th>Phone</th><th>Language</th></tr></thead>
              <tbody>{workers.map((w: any) => <tr key={w.id}><td className="mono small nowrap">{w.id}</td><td>{w.name}</td><td className="small nowrap">{w.phone}</td><td>{LANG[w.lang] || w.lang}</td></tr>)}</tbody></table></div>
          ) : <Empty text="Worker list not available." />}
        </div>
      </div>
    </>
  );
}
