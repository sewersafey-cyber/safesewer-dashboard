"use client";
import { useEffect, useState } from "react";
import { useApp, usePoll } from "@/components/AppContext";
import { fmtT, Loading, TASK_TYPES } from "@/components/ui";
import { HOUR } from "@/lib/helpers";

const LANG: Record<string, string> = { en: "English", hi: "Hindi", mr: "Marathi" };
const localInput = (ms: number) => { const d = new Date(ms); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export default function Tasks() {
  const { api, refresh, toast } = useApp();
  const base = usePoll(async (a) => ({ mh: await a.get("/manholes"), workers: await a.get("/workers").catch(() => []) }), [], { live: false });
  const { data, error } = usePoll(async (a) => ({ tk: await a.get("/tasks"), em: await a.get("/emergencies").catch(() => []) }));
  const [f, setF] = useState({ manhole_id: "", type: "cleaning", worker_id: "", due: localInput(Date.now() + 4 * HOUR), note: "" });
  useEffect(() => {
    if (base.data) setF((x) => ({ ...x, manhole_id: x.manhole_id || base.data.mh[0]?.id || "", worker_id: x.worker_id || base.data.workers[0]?.id || "" }));
  }, [base.data]);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });

  async function add() {
    await api.post("/tasks", { manhole_id: f.manhole_id, type: f.type, worker_id: f.worker_id, due_at: new Date(f.due).toISOString(), note: f.note });
    setF({ ...f, note: "" }); toast("Task assigned"); refresh();
  }
  const workers = base.data?.workers || [];
  return (
    <>
      <h1>Tasks &amp; workers</h1>
      <p className="sub">Assign work to cleaners. A task or check-in never means entry is allowed.</p>
      <div className="grid g2" style={{ gridTemplateColumns: "1fr 2fr" }}>
        <div className="card"><h2>New task</h2>
          <div className="grid" style={{ gap: 8 }}>
            <label>Manhole<br /><select value={f.manhole_id} onChange={set("manhole_id")}>{(base.data?.mh || []).map((m: any) => <option key={m.id}>{m.id}</option>)}</select></label>
            <label>Type<br /><select value={f.type} onChange={set("type")}>{Object.entries(TASK_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Worker<br /><select value={f.worker_id} onChange={set("worker_id")}>{workers.map((w: any) => <option key={w.id} value={w.id}>{w.name} ({w.id}, {w.lang})</option>)}</select></label>
            <label>Due<br /><input type="datetime-local" value={f.due} onChange={set("due")} /></label>
            <label>Note<br /><textarea rows={2} style={{ width: "100%" }} value={f.note} onChange={set("note")} /></label>
            <button className="btn" onClick={add} disabled={!f.manhole_id || !f.worker_id}>Assign task</button>
          </div>
        </div>
        <div className="card"><h2>Tasks</h2>
          {!data ? <Loading error={error} /> : (
            <table><thead><tr><th>ID</th><th>Manhole</th><th>Type</th><th>Worker</th><th>Due</th><th>Status</th></tr></thead>
              <tbody>{data.tk.map((t: any) => (
                <tr key={t.id}><td>{t.id}</td><td>{t.manhole_id}</td><td>{TASK_TYPES[t.type] || t.type}<div className="small muted">{t.note}</div></td><td>{t.worker_id || "-"}</td>
                  <td className="small">{fmtT(t.due_at)}</td><td><b>{t.status}</b>{t.done_at && <div className="small muted">{fmtT(t.done_at)}</div>}</td></tr>))}</tbody></table>
          )}
        </div>
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card"><h2>Workers</h2>
          {workers.length ? <table><thead><tr><th>ID</th><th>Name</th><th>Phone</th><th>Language</th></tr></thead>
            <tbody>{workers.map((w: any) => <tr key={w.id}><td>{w.id}</td><td>{w.name}</td><td>{w.phone}</td><td>{LANG[w.lang] || w.lang}</td></tr>)}</tbody></table>
            : <p className="muted">Worker list not available.</p>}
        </div>
        <div className="card"><h2>Emergency (SOS) log</h2>
          {data?.em?.length ? <table><thead><tr><th>Time</th><th>Worker</th><th>Near</th><th>Status</th></tr></thead>
            <tbody>{data.em.map((e: any) => <tr key={e.id}><td className="small">{fmtT(e.ts)}</td><td>{e.worker_id}</td><td>{e.manhole_id || "-"}</td><td>{e.status}</td></tr>)}</tbody></table>
            : <p className="muted">No SOS received.</p>}
        </div>
      </div>
    </>
  );
}
