"use client";
import Icon from "@/components/Icon";
import { useState } from "react";
import { useApp, usePoll } from "@/components/AppContext";
import { isStaff } from "@/lib/auth";
import { Loading, alertText, fmtT, statusLabel, SAFETY } from "@/components/ui";
import { HOUR, allSuggestions, exportCsv } from "@/lib/helpers";

const ACT: Record<string, [string, string]> = { all: ["report", "All"], alert: ["bell", "Alerts"], task: ["tasks", "Tasks"], sos: ["sos", "SOS"], export: ["download", "Exports"], system: ["device", "System"] };
const actCat = (a: string) => a.startsWith("alert") ? "alert" : a.startsWith("task") ? "task" : a.startsWith("emergency") ? "sos" : a.startsWith("export") ? "export" : "system";
const ACT_TEXT: Record<string, string> = { alert_raised: "raised alert", alert_closed: "closed alert", alert_acknowledged: "acknowledged alert", task_created: "assigned task", task_accepted: "accepted task", task_done: "finished task",
  emergency: "sent an SOS", emergency_resolved: "marked SOS handled", export_csv: "exported CSV for", export_pdf: "created a PDF report", login: "signed in", scenario_started: "started demo scenario", mock_started: "started the simulator" };
const actText = (a: string) => ACT_TEXT[a] || a.replace(/_/g, " ");

export default function Reports() {
  const { api, toast, user } = useApp();
  const staff = isStaff(user);
  const list = usePoll((a) => a.get("/manholes"), [], { live: false });
  const audit = usePoll((a) => (staff ? a.get("/audit") : Promise.resolve(null)));
  const [mh, setMh] = useState("");
  const [hours, setHours] = useState(24);
  const [report, setReport] = useState<any>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const id = mh || list.data?.[0]?.id;

  const live = api.source === "live"; // the simulator has no server files
  async function serverFile(path: string, filename: string) {
    setBusy(path);
    try { await api.download(path, filename); toast("Downloaded " + filename); }
    catch (e: any) { toast("Download failed: " + (e.message || e)); }
    finally { setBusy(null); }
  }
  async function pdf() {
    const [m, al, dv] = await Promise.all([api.get("/manholes"), api.get("/alerts?status=open"), api.get("/devices")]);
    setReport({ m, al, dv, sg: await allSuggestions(api, m), at: new Date() });
    api.post("/audit", { action: "export_pdf", target: "all", detail: { kind: "status report" } }).catch(() => {});
    setTimeout(() => window.print(), 200);
  }
  const all = (list.data || []).map((m: any) => m.id);
  const [pick, setPick] = useState<string[]>([]);
  const chosen = pick.length ? pick : all;
  const toggle = (m: string) => setPick((p) => (p.includes(m) ? p.filter((x) => x !== m) : [...p, m]));
  async function csv() {
    let rows = 0;
    for (const m of chosen) rows += await exportCsv(api, m, Date.now() - hours * HOUR, Date.now());
    toast(`CSV downloaded: ${chosen.length} file${chosen.length > 1 ? "s" : ""}, ${rows} rows`);
  }
  const [cat, setCat] = useState("all");
  const [q, setQ] = useState("");
  const log: any[] = audit.data || [];
  const shown = log.filter((x) => (cat === "all" || actCat(x.action) === cat) && (!q || JSON.stringify(x).toLowerCase().includes(q.toLowerCase()))).slice(0, 150);
  const today = log.filter((x) => Date.now() - Date.parse(x.ts) < 24 * HOUR);
  const cnt = (c: string) => today.filter((x) => actCat(x.action) === c).length;
  const hourly = Array.from({ length: 24 }, (_, i) => today.filter((x) => Math.floor((Date.now() - Date.parse(x.ts)) / HOUR) === 23 - i).length);
  const hmax = Math.max(1, ...hourly);
  const days: Record<string, any[]> = {};
  shown.forEach((x) => { const k = new Date(x.ts).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }); (days[k] = days[k] || []).push(x); });

  return (
    <>
      <div className="no-print">
        <div className="rp-kpis">
          <div className="rp-kpi"><span className="rp-ic">{ACT.all[0] && <Icon name="report" size={20} />}</span><div><b>{today.length}</b><span>actions in 24 h</span></div>
            <div className="rp-spark" title="Actions per hour, last 24 h">{hourly.map((v, i) => <i key={i} style={{ height: `${Math.max(6, (v / hmax) * 100)}%`, opacity: v ? 1 : .25 }} />)}</div></div>
          {(["alert", "task", "sos", "export"] as const).map((c) => (
            <button key={c} className={"rp-kpi click" + (cat === c ? " on" : "")} onClick={() => setCat(cat === c ? "all" : c)}>
              <span className={"rp-ic " + c}><Icon name={ACT[c][0]} size={20} /></span><div><b>{cnt(c)}</b><span>{ACT[c][1]} · 24 h</span></div></button>))}
        </div>

        <div className="rp-main">
          <div className="card rp-export">
            <div className="card-head"><h2>Export data</h2></div>
            <div className="rp-lbl">Manholes <span className="muted">{pick.length ? `${pick.length} selected` : "all"}</span></div>
            <div className="pick">{all.map((m: string) => <button key={m} className={"pk" + (pick.includes(m) ? " on" : "")} onClick={() => toggle(m)}><b className="mono">{m}</b></button>)}
              {pick.length > 0 && <button className="pk" onClick={() => setPick([])}>Clear</button>}</div>
            <div className="rp-lbl">Period</div>
            <div className="tabs">{[[6, "6 h"], [24, "24 h"], [48, "48 h"], [168, "7 days"]].map(([h, l]) => <button key={h} className={hours === h ? "on" : ""} onClick={() => setHours(Number(h))}>{l}</button>)}</div>
            <div className="rp-formats">
              <button className="rp-fmt" disabled={!chosen.length} onClick={csv}>
                <span className="rp-fmt-ic csv">CSV</span><span><b>Sensor readings</b><span>Every reading for {chosen.length} manhole{chosen.length > 1 ? "s" : ""}, last {hours < 168 ? `${hours} h` : "7 days"}. Opens in Excel.</span></span><Icon name="download" size={18} /></button>
              <button className="rp-fmt" onClick={pdf}>
                <span className="rp-fmt-ic pdf">PDF</span><span><b>Status report</b><span>Manholes, open alerts, devices and suggested actions right now. Print or save as PDF.</span></span><Icon name="download" size={18} /></button>
            </div>
            {live && <div className="row small" style={{ marginTop: 8 }}>
              <button className="btn small ghost" disabled={!!busy} onClick={() => serverFile("/export.csv", "safesewer_readings.csv")}>{busy === "/export.csv" ? "Downloading…" : "Server CSV (all, 24 h)"}</button>
              <button className="btn small ghost" disabled={!!busy} onClick={() => serverFile("/report.pdf", "safesewer_report.pdf")}>{busy === "/report.pdf" ? "Downloading…" : "Server PDF"}</button></div>}
            <p className="small muted" style={{ margin: "auto 0 0" }}>Gas values in exports are raw sensor counts, not ppm. Every export is recorded in the audit trail.</p>
          </div>

          <div className="card rp-audit">
            <div className="card-head"><h2>Activity</h2><span className="small muted">who did what, newest first</span><span className="spacer" />
              <div className="search"><Icon name="search" size={14} /><input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search activity" /></div></div>
            <div className="tabs" style={{ marginBottom: 8 }}>{Object.entries(ACT).map(([k, [, l]]) => <button key={k} className={cat === k ? "on" : ""} onClick={() => setCat(k)}>{l}</button>)}</div>
            {!staff ? <p className="muted">Only staff can see the activity log.</p> : !audit.data ? <Loading error={audit.error} /> : !shown.length ? <p className="muted small">Nothing matches.</p> : (
              <div className="rp-tl">{Object.entries(days).map(([day, items]) => (
                <div key={day}><div className="rp-day">{day}</div>
                  {items.map((x: any, i: number) => { const c = actCat(x.action); return (
                    <div key={i} className="rp-ev">
                      <span className={"rp-dot " + c}><Icon name={ACT[c][0]} size={13} /></span>
                      <div className="rp-ev-b"><div><b>{x.actor}</b> {actText(x.action)} {x.target && x.target !== "-" && <span className="mono rp-tgt">{x.target}</span>}</div>
                        {x.detail && <div className="small muted">{typeof x.detail === "object" ? Object.entries(x.detail).map(([k, v]) => `${k}: ${v}`).join(" · ") : x.detail}</div>}</div>
                      <span className="small muted nowrap">{new Date(x.ts).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false })}</span>
                    </div>); })}
                </div>))}</div>
            )}
          </div>
        </div>
      </div>
      {report && (
        <div className="print-only">
          <h1>SafeSewer status report</h1>
          <p>Generated {report.at.toLocaleString("en-IN", { hour12: false })}{report.m.some((m: any) => m.simulated) && <> · <b>CONTAINS SIMULATED DATA - NOT FROM A REAL DEPLOYMENT</b></>}</p>
          <div className="card"><h2>Manholes</h2><table><thead><tr><th>Manhole</th><th>Status</th><th>Water level (cm)</th><th>MQ-136 / MQ-7 / MQ-4 raw</th><th>SHI</th><th>DRP</th></tr></thead>
            <tbody>{report.m.map((m: any) => <tr key={m.id}><td>{m.id} {m.name}</td><td>{statusLabel(m.status)}</td><td>{m.latest?.water_level_cm ?? "no reading"}</td>
              <td>{m.latest?.gas_raw?.mq136} / {m.latest?.gas_raw?.mq7} / {m.latest?.gas_raw?.mq4}</td><td>{m.shi_score ?? "insufficient data"}</td><td>{m.drp_score ?? "-"}</td></tr>)}</tbody></table></div>
          <div className="card"><h2>Open alerts ({report.al.length})</h2><table><tbody>{report.al.length ? report.al.map((a: any) => <tr key={a.id}><td>{fmtT(a.created_at)}</td><td>{a.manhole_id}</td><td>{a.level}</td><td>{alertText(a)}</td><td>{a.status}</td></tr>) : <tr><td>None</td></tr>}</tbody></table></div>
          <div className="card"><h2>Devices</h2><table><tbody>{report.dv.map((d: any) => <tr key={d.id}><td>{d.id}</td><td>{d.manhole_id}</td><td>{d.online ? "online" : "offline"}</td><td>{d.battery_v} V</td><td>{d.rssi_dbm} dBm</td><td>last seen {fmtT(d.last_seen)}</td></tr>)}</tbody></table></div>
          <div className="card"><h2>Suggested actions (rule based)</h2>{report.sg.length ? report.sg.map((s: any, i: number) => <p key={i}>{s.priority ? `[${s.priority}] ` : ""}{s.manhole_id}: {s.text}</p>) : <p>None</p>}</div>
          <div className="safety-print">Gas values are raw MQ sensor counts, not concentrations. SHI and DRP describe pipe condition, not worker safety. This report never states that a manhole is safe to enter. {SAFETY}</div>
        </div>
      )}
    </>
  );
}
