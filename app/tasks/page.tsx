"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, SimTag, fmtT, ago, Loading, Empty, PageHead, TASK_TYPES, mhHref, SAFETY } from "@/components/ui";
import Icon from "@/components/Icon";
import { HOUR } from "@/lib/helpers";
import { OnSiteNow, VisitLog, Wa } from "@/components/SiteVisits";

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
      a.get("/tasks"), a.get("/emergencies").catch(() => []), a.get("/site-visits?status=all&limit=100").catch(() => null), a.get("/alerts?status=open").catch(() => []),
    ]);
    return { tk, em, ci, al };
  });
  const [show, setShow] = useState(false);
  const [f, setF] = useState({ manhole_id: "", type: "cleaning", worker_id: "", due: localInput(Date.now() + 4 * HOUR), note: "" });
  useEffect(() => {
    if (base.data) setF((x) => ({ ...x, manhole_id: x.manhole_id || base.data.mh[0]?.id || "", worker_id: x.worker_id || "" }));
  }, [base.data]);
  const set = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  useEffect(() => {
    const mh = new URLSearchParams(window.location.search).get("mh");
    if (mh) { setShow(true); setF((x) => ({ ...x, manhole_id: mh })); }
  }, []);

  async function add() {
    await api.post("/tasks", { manhole_id: f.manhole_id, type: f.type, worker_id: f.worker_id, due_at: new Date(f.due).toISOString(), note: f.note });
    setF({ ...f, note: "" }); setShow(false); toast("Task assigned. The cleaner sees it in the mobile app."); refresh();
  }
  async function resolve(id: any) { await api.post(`/emergencies/${id}/resolve`, {}); toast("SOS marked handled and logged"); refresh(); }

  const workers = base.data?.workers || [];
  const wName = (id: string) => workers.find((w: any) => w.id === id)?.name || id || "Not assigned";
  const col = (t: any) => t.status === "done" ? "done" : (data?.ci || []).some((c: any) => c.task_id === t.id && c.status !== "out") ? "checked_in" : t.status;
  const dangerAt = (mh: string) => (data?.al || []).some((a: any) => a.manhole_id === mh && a.level === "danger");

  return (
    <>
      <PageHead title="Tasks & workers" sub="Assign work to cleaners. A task or a QR check-in never means entry is allowed.">
        <button className="btn" onClick={() => setShow(!show)}><Icon name="plus" size={16} />{show ? "Close form" : "New task"}</button>
      </PageHead>

      {show && (() => {
        const mhs = base.data?.mh || [];
        const load = (id: string) => (data?.tk || []).filter((t: any) => t.worker_id === id && t.status !== "done").length;
        const now = Date.now();
        const at = (h: number, m = 0, addDay = 0) => { const d = new Date(); d.setDate(d.getDate() + addDay); d.setHours(h, m, 0, 0); return d.getTime(); };
        const presets: [string, number][] = [["In 1 h", now + HOUR], ["In 4 h", now + 4 * HOUR], ["Today 6 PM", at(18)], ["Tomorrow 9 AM", at(9, 0, 1)]];
        const pick = (k: string, v: string) => setF({ ...f, [k]: v });
        const w = workers.find((x: any) => x.id === f.worker_id);
        const danger = dangerAt(f.manhole_id);
        return (
          <div className="card newtask" style={{ marginBottom: 14 }}>
            <div className="card-head"><h2>New task</h2><span className="small muted">Click to choose · the cleaner sees it in the mobile app</span><span className="spacer" />
              <button className="icon-btn" aria-label="Close" onClick={() => setShow(false)}>×</button></div>

            <div className="nt-row"><div className="nt-lbl">Manhole</div>
              <div className="pick">{mhs.map((m: any) => (
                <button key={m.id} className={"pk" + (f.manhole_id === m.id ? " on" : "")} onClick={() => pick("manhole_id", m.id)} title={m.name}>
                  <span className="dot" style={{ background: `var(--${m.status === "danger" ? "danger" : m.status === "warning" ? "warning" : m.status === "offline" ? "offline" : "ok"})` }} />
                  <b className="mono">{m.id}</b><span className="muted">{m.name}</span></button>))}</div></div>

            <div className="nt-row"><div className="nt-lbl">Job</div>
              <div className="pick">{([["cleaning", "drop", "Desilting / cleaning"], ["device_maintenance", "device", "Battery, sensor, enclosure"], ["inspection", "search", "Look and report"]] as const).map(([k, ic, sub]) => (
                <button key={k} className={"pk big" + (f.type === k ? " on" : "")} onClick={() => pick("type", k)}>
                  <Icon name={ic} size={18} /><span><b>{TASK_TYPES[k] || k}</b><span className="muted">{sub}</span></span></button>))}</div></div>

            <div className="nt-row"><div className="nt-lbl">Cleaner</div>
              <div className="pick">{workers.map((x: any) => { const n = load(x.id); return (
                <button key={x.id} className={"pk" + (f.worker_id === x.id ? " on" : "")} onClick={() => pick("worker_id", x.id)}>
                  <span className="av">{x.name.split(" ").map((p: string) => p[0]).slice(-2).join("").toUpperCase()}</span>
                  <span><b>{x.name}</b><span className="muted">{LANG[x.lang] || x.lang} · {n ? `${n} open task${n > 1 ? "s" : ""}` : "free"}</span></span></button>); })}</div></div>

            <div className="nt-row"><div className="nt-lbl">Due</div>
              <div className="pick">{presets.map(([l, ms]) => (
                <button key={l} className={"pk" + (f.due === localInput(ms) ? " on" : "")} onClick={() => pick("due", localInput(ms))}>{l}</button>))}
                <input type="datetime-local" className="pk-input" value={f.due} onChange={set("due")} aria-label="Custom due time" /></div></div>

            <div className="nt-row"><div className="nt-lbl">Note</div>
              <input className="pk-input" style={{ flex: 1 }} placeholder="Optional, e.g. bring the long rod, check the lid hinge" value={f.note} onChange={set("note")} /></div>

            <div className="nt-foot">
              {danger
                ? <div className="nt-warn"><Icon name="danger" size={16} />{f.manhole_id} has an open DANGER alert. The cleaner will see it. Do not enter.</div>
                : <div className="small muted">{f.manhole_id && w ? <><b>{TASK_TYPES[f.type]}</b> at <b>{f.manhole_id}</b> for <b>{w.name}</b>, due {fmtT(new Date(f.due).toISOString())}</> : "Pick a manhole and a cleaner."}</div>}
              <span className="spacer" />
              <button className="btn ghost" onClick={() => setShow(false)}>Cancel</button>
              <button className="btn" onClick={add} disabled={!f.manhole_id || !f.worker_id}><Icon name="check" size={16} />Assign task</button>
            </div>
          </div>
        );
      })()}

      <OnSiteNow visits={data ? data.ci : null} />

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
                  <td>{e.worker_name || wName(e.worker_id)} <SimTag x={e} />{e.status === "open" && (e.worker_phone || workers.find((w: any) => w.id === e.worker_id)?.phone) && <><br /><a className="small" href={`tel:${e.worker_phone || workers.find((w: any) => w.id === e.worker_id)?.phone}`}>Call</a></>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{e.manhole_id ? <Link href={mhHref(e.manhole_id)}>{e.manhole_id}</Link> : "-"}
                    {e.lat != null && e.lon != null && <><br /><a className="small" target="_blank" rel="noopener noreferrer" href={`https://www.openstreetmap.org/?mlat=${e.lat}&mlon=${e.lon}#map=18/${e.lat}/${e.lon}`}>Map</a></>}</td>
                  <td>{e.status === "open" ? <Chip s="danger" label="Open" /> : <Chip s="closed" label="Handled" />}</td>
                  <td>{e.status === "open" && <button className="btn small danger" onClick={() => resolve(e.id)}>Mark handled</button>}</td>
                </tr>))}</tbody></table></div>
          ) : <div className="sos-clear"><Icon name="check" size={18} /><span><b>No SOS received.</b> An SOS from the cleaner app shows here and as a red banner on every page.</span></div>}
          <p className="small muted" style={{ margin: "10px 0 0" }}><Icon name="phone" size={12} /> The cleaner app also has direct Call / SMS to the supervisor, which works without internet.</p>
        </div>
        <div className="card">
          <div className="card-head"><Icon name="users" size={18} /><h2>Workers</h2></div>
          {workers.length ? (
            <div className="wk-list">{workers.map((w: any) => {
              const open = (data?.tk || []).filter((t: any) => t.worker_id === w.id && t.status !== "done");
              return (
                <div key={w.id} className="wk-row">
                  <span className="av">{w.name.split(" ").map((p: string) => p[0]).slice(-2).join("").toUpperCase()}</span>
                  <span className="wk-who"><b>{w.name}</b><span className="small muted">{w.id} · {LANG[w.lang] || w.lang}</span></span>
                  {open.length ? <Chip s="info" label={`${open.length} open task${open.length > 1 ? "s" : ""}`} /> : <Chip s="no_alert" label="Free" />}
                  <a className="btn small ghost" href={`tel:${w.phone}`} title={w.phone}><Icon name="phone" size={14} />Call</a>
                  <Wa phone={w.phone} />
                </div>);
            })}</div>
          ) : <Empty text="Worker list not available." />}
        </div>
      </div>
      <div style={{ marginTop: 14 }}><VisitLog visits={data ? data.ci : null} /></div>
    </>
  );
}
