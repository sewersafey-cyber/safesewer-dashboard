"use client";
// Live view of what the backend stores in the database (Supabase Postgres), newest first.
// GET /db/recent?table=... (contract v0.10). Refreshes every 5 s; new rows flash.
import { useEffect, useRef, useState } from "react";
import { usePoll } from "@/components/AppContext";
import { Loading, PageHead } from "@/components/ui";
import Icon from "@/components/Icon";

const TABLES: [string, string, string][] = [
  ["site_visits", "Site visits", "One row per QR check-in. Updated on I'M OUT / overdue."],
  ["visit_locations", "Phone locations", "Live phone location during a visit (max 1 per 15 s)."],
  ["emergencies", "SOS", "Every SOS from the app."],
  ["alerts", "Alerts", "Danger / warning alerts raised by the server rules."],
  ["sms_deliveries", "SMS sent", "Every SMS the server sent or logged. Numbers masked."],
  ["workers", "Cleaners", "Accounts. Passwords are stored only as a hash and never shown."],
  ["sensor_readings", "Sensor readings", "Raw readings uploaded by the nodes."],
  ["audit", "Audit log", "Who did what, when."],
];

const fmt = (v: any) => {
  if (v == null) return <span className="muted">null</span>;
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "object") return <code className="db-json">{JSON.stringify(v)}</code>;
  const s = String(v);
  if (/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(s)) {
    const d = new Date(s);
    return <span title={s}>{d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}</span>;
  }
  return s.length > 80 ? <span title={s}>{s.slice(0, 80)}…</span> : s;
};

export default function Database() {
  const [table, setTable] = useState("site_visits");
  const { data, error } = usePoll((a) => a.get(`/db/recent?table=${table}&limit=50`), [table]);
  const seen = useRef<Record<string, Set<string>>>({});
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  const keyOf = (r: any, cols: string[]) => String(r.id ?? r.visit_id ?? cols.map((c) => r[c]).join("|"));

  useEffect(() => {
    if (!data || data.table === undefined) return;
    const cols: string[] = data.columns || [];
    const keys = (data.rows || []).map((r: any) => keyOf(r, cols) + JSON.stringify(r));
    const s = seen.current[table];
    if (!s) { seen.current[table] = new Set(keys); setFresh(new Set()); return; }
    const n = new Set<string>(keys.filter((k: string) => !s.has(k)));
    keys.forEach((k: string) => s.add(k));
    setFresh(n);
    if (n.size) setTimeout(() => setFresh(new Set()), 4000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const info = TABLES.find((t) => t[0] === table)!;
  const cols: string[] = data?.columns || [];
  return (
    <>
      <PageHead title="Database" sub="Live rows from the SafeSewer database (Supabase Postgres), exactly as stored. Refreshes every 5 seconds; new or changed rows flash green." />
      <div className="tabs db-tabs" role="tablist" style={{ marginBottom: 12, flexWrap: "wrap" }}>
        {TABLES.map(([k, l]) => <button key={k} className={table === k ? "on" : ""} onClick={() => setTable(k)}>{l}</button>)}
      </div>
      <div className="card">
        <div className="card-head"><Icon name="report" size={18} /><h2><code>{data?.table || table}</code></h2>
          <span className="small muted">{info[2]}</span><span className="spacer" />
          <span className="small muted">{data ? `${(data.rows || []).length} newest rows` : ""}</span></div>
        {!data ? <Loading error={error} /> : (data.rows || []).length === 0 ? <div className="small muted">No rows yet.</div> : (
          <div className="table-wrap db-wrap"><table className="db-table">
            <thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>{data.rows.map((r: any, i: number) => {
              const k = keyOf(r, cols) + JSON.stringify(r);
              return <tr key={i} className={fresh.has(k) ? "db-new" : ""}>{cols.map((c) => <td key={c}>{fmt(r[c])}</td>)}</tr>;
            })}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
