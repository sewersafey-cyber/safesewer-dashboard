"use client";
import Icon from "@/components/Icon";
import { useState } from "react";
import { useApp, usePoll } from "@/components/AppContext";
import { isStaff } from "@/lib/auth";
import { Loading, alertText, fmtT, statusLabel, SAFETY } from "@/components/ui";
import { HOUR, allSuggestions, exportCsv } from "@/lib/helpers";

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
  return (
    <>
      <div className="no-print">
        <p className="hint"><Icon name="info" size={14} />Download data and see who did what.</p>
        <div className="grid g2">
          <div className="card"><h2>CSV export</h2>
            <div className="row">Manhole <select value={id || ""} onChange={(e) => setMh(e.target.value)}>{(list.data || []).map((m: any) => <option key={m.id}>{m.id}</option>)}</select>
              Last <select value={hours} onChange={(e) => setHours(Number(e.target.value))}><option value={6}>6 h</option><option value={24}>24 h</option><option value={48}>48 h</option></select>
              <button className="btn" disabled={!id} onClick={async () => toast(`CSV downloaded (${await exportCsv(api, id, Date.now() - hours * HOUR, Date.now())} rows)`)}>⬇ Download CSV</button></div>
            {live && <p className="small"><button className="btn small ghost" disabled={!!busy} onClick={() => serverFile("/export.csv", "safesewer_readings.csv")}>{busy === "/export.csv" ? "Downloading…" : "Server export (all manholes, 24 h)"}</button></p>}
          </div>
          <div className="card"><h2>PDF report</h2>
            <p className="small muted">Opens a print view of the current status. Choose “Save as PDF” in the print window.</p>
            <button className="btn" onClick={pdf}>Create PDF report</button>
            {live && <p className="small"><button className="btn small ghost" disabled={!!busy} onClick={() => serverFile("/report.pdf", "safesewer_report.pdf")}>{busy === "/report.pdf" ? "Downloading…" : "Server PDF report"}</button></p>}
          </div>
        </div>
        <div className="card" style={{ marginTop: 14 }}><h2>Audit trail</h2>
          {!staff ? <p className="muted">Only staff can see the audit trail.</p> : !audit.data ? <Loading error={audit.error} /> : (
            <div className="table-wrap"><table><thead><tr><th>Time</th><th>Who</th><th>Action</th><th>Target</th><th>Detail</th></tr></thead>
              <tbody>{audit.data.slice(0, 100).map((x: any, i: number) => (
                <tr key={i}><td className="small">{fmtT(x.ts)}</td><td>{x.actor}</td><td>{x.action}</td><td>{x.target}</td>
                  <td className="small">{typeof x.detail === "object" ? JSON.stringify(x.detail) : x.detail}</td></tr>))}</tbody></table></div>
          )}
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
