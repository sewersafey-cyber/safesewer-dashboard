"use client";
// Cleaner site visits from the mobile app (QR check-in -> "I'm out").
// Backend contract v0.8: GET /site-visits?status=open|all, visit {visit_id, worker_*, manhole_id,
// checkin_at, expected_out_at, checkout_at, status on_site|out|overdue, minutes_on_site, manhole{status,...}}.
// A check-in only records arrival. It never means entry is allowed.
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Chip, fmtT, mhHref } from "./ui";
import Icon from "./Icon";

export const hm = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false }) : "-";

export function minsLeft(v: any) {
  return v.expected_out_at ? Math.round((Date.parse(v.expected_out_at) - Date.now()) / 60000) : null;
}

/** Short beep made in the browser (no sound file). Danger = 3 fast high beeps. */
export function beep(kind: "info" | "danger" = "info") {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    const notes = kind === "danger" ? [1568, 1568, 1568, 2093] : [880, 1320];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "square"; o.frequency.value = f;
      const t = ctx.currentTime + i * 0.18;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.15, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.16);
    });
    setTimeout(() => ctx.close(), 1500);
  } catch { /* browser blocked sound until the page is clicked */ }
}

export function VisitStatus({ v }: { v: any }) {
  if (v.status === "overdue") return <Chip s="danger" label="NOT OUT - overdue" />;
  if (v.status === "on_site") return <Chip s="info" label="On site" />;
  return <Chip s="closed" label="Out" />;
}

export function MhState({ m }: { m: any }) {
  const s = m?.status || "offline";
  return <Chip s={s} label={s === "no_alert" ? "No alert" : s === "offline" ? "No data" : s === "danger" ? "DANGER" : "Warning"} />;
}

/** Pop-up cards, bottom right, for each NEW check-in (and each newly overdue visit). */
export function VisitPopups({ visits }: { visits: any[] | null }) {
  const seen = useRef<Set<string> | null>(null);
  const [pops, setPops] = useState<{ key: string; v: any; kind: "in" | "overdue" }[]>([]);
  useEffect(() => {
    if (!visits) return;
    const keys = visits.map((v) => [`${v.visit_id}:in`, v.status === "overdue" ? `${v.visit_id}:overdue` : ""]).flat().filter(Boolean);
    if (!seen.current) {
      // First load: only check-ins from the last 2 minutes pop up, not the whole list.
      const fresh = visits.filter((v) => Date.now() - Date.parse(v.checkin_at) < 120000).map((v) => `${v.visit_id}:in`);
      seen.current = new Set(keys.filter((k) => !fresh.includes(k)));
    }
    const add = visits.flatMap((v) => {
      const out: { key: string; v: any; kind: "in" | "overdue" }[] = [];
      if (!seen.current!.has(`${v.visit_id}:in`)) out.push({ key: `${v.visit_id}:in`, v, kind: "in" });
      if (v.status === "overdue" && !seen.current!.has(`${v.visit_id}:overdue`)) out.push({ key: `${v.visit_id}:overdue`, v, kind: "overdue" });
      return out;
    });
    if (!add.length) return;
    add.forEach((p) => seen.current!.add(p.key));
    beep(add.some((p) => p.kind === "overdue" || p.v.manhole?.status === "danger") ? "danger" : "info");
    setPops((x) => [...add, ...x].slice(0, 4));
    // Check-in pop-ups go away after 1 minute; "not out" stays until closed.
    add.filter((p) => p.kind === "in").forEach((p) => setTimeout(() => setPops((x) => x.filter((q) => q.key !== p.key)), 60000));
  }, [visits]);

  if (!pops.length) return null;
  const close = (k: string) => setPops((x) => x.filter((p) => p.key !== k));
  return (
    <div className="visit-pops" aria-live="assertive">
      {pops.map(({ key, v, kind }) => {
        const m = v.manhole || {};
        const bad = kind === "overdue" || m.status === "danger";
        return (
          <div key={key} className={"visit-pop" + (bad ? " bad" : "")} role="alert">
            <div className="vp-head">
              <Icon name={kind === "overdue" ? "danger" : "users"} size={16} />
              <b>{kind === "overdue" ? "CLEANER NOT OUT" : "Cleaner checked in"}</b>
              <span className="spacer" />
              <button className="icon-btn" aria-label="Close" onClick={() => close(key)}>×</button>
            </div>
            <div className="vp-body">
              <div><b>{v.worker_name || v.worker_id}</b> <span className="muted">({v.worker_id})</span></div>
              <div>at <Link href={mhHref(v.manhole_id)}><b>{v.manhole_id}</b></Link> · {hm(v.checkin_at)}
                {kind === "overdue" ? <> · should be out by {hm(v.expected_out_at)}</> : <> · out by {hm(v.expected_out_at)}</>}
              </div>
              <div className="row" style={{ gap: 6, marginTop: 4 }}>
                <span className="small muted">Manhole now:</span><MhState m={m} />
                {m.open_alerts ? <span className="small">{m.open_alerts} open alert{m.open_alerts > 1 ? "s" : ""}</span> : null}
              </div>
            </div>
            <div className="vp-foot">
              {v.worker_phone && <a className="btn small" href={`tel:${v.worker_phone}`}><Icon name="phone" size={14} />Call {v.worker_name?.split(" ")[0] || "cleaner"}</a>}
              <Wa phone={v.worker_phone} text={`SafeSewer: ${v.manhole_id}`} />
              <Link className="btn small ghost" href="/tasks/#onsite">On site now</Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** "On site now" table (on_site + overdue). */
export function OnSiteNow({ visits }: { visits: any[] | null }) {
  const open = (visits || []).filter((v) => v.status !== "out")
    .sort((a, b) => (a.status === "overdue" ? -1 : 0) - (b.status === "overdue" ? -1 : 0) || Date.parse(b.checkin_at) - Date.parse(a.checkin_at));
  return (
    <div className="card" id="onsite" style={{ marginBottom: 14 }}>
      <div className="card-head"><Icon name="users" size={18} /><h2>On site now</h2><span className="c-badge">{open.length}</span>
        <span className="small muted">From QR check-ins in the cleaner app. Check-in is arrival only, not permission to enter.</span></div>
      {!visits ? <div className="small muted">Loading…</div> : open.length ? (
        <div className="table-wrap"><table><thead><tr><th>Cleaner</th><th>Manhole</th><th>Checked in</th><th>Out by</th><th>Status</th><th>Manhole now</th><th>Phone location</th><th></th></tr></thead>
          <tbody>{open.map((v) => {
            const left = minsLeft(v);
            return (
              <tr key={v.visit_id} style={v.status === "overdue" ? { background: "var(--danger-bg)" } : undefined}>
                <td><b>{v.worker_name || v.worker_id}</b><br /><span className="small muted">{v.worker_id}</span></td>
                <td><Link href={mhHref(v.manhole_id)}>{v.manhole_id}</Link></td>
                <td style={{ whiteSpace: "nowrap" }}>{hm(v.checkin_at)}<br /><span className="small muted">{v.minutes_on_site} min on site{v.created_offline ? " · sent late (offline)" : ""}</span></td>
                <td style={{ whiteSpace: "nowrap" }}>{hm(v.expected_out_at)}<br /><span className={"small" + (left != null && left < 0 ? "" : " muted")} style={left != null && left < 0 ? { color: "var(--danger)", fontWeight: 700 } : undefined}>
                  {left == null ? "" : left < 0 ? `${-left} min late` : `${left} min left`}</span></td>
                <td><VisitStatus v={v} /></td>
                <td><MhState m={v.manhole} /></td>
                <td><Where v={v} /></td>
                <td>{v.worker_phone && <a className={"btn small" + (v.status === "overdue" ? " danger" : " ghost")} href={`tel:${v.worker_phone}`}><Icon name="phone" size={14} />Call</a>}{" "}<Wa phone={v.worker_phone} text={`SafeSewer: ${v.manhole_id}`} /></td>
              </tr>);
          })}</tbody></table></div>
      ) : <div className="sos-clear"><Icon name="check" size={18} /><span><b>Nobody checked in right now.</b> When a cleaner scans a manhole QR, they appear here and a pop-up shows on every page.</span></div>}
    </div>
  );
}

/** Full visit log, newest first. */
export function VisitLog({ visits }: { visits: any[] | null }) {
  const rows = [...(visits || [])].sort((a, b) => Date.parse(b.checkin_at) - Date.parse(a.checkin_at));
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="card-head"><Icon name="report" size={18} /><h2>Site visit log</h2><span className="small muted">Every QR check-in from the app, newest first</span></div>
      {rows.length ? (
        <div className="table-wrap"><table><thead><tr><th>Checked in</th><th>Cleaner</th><th>Manhole</th><th>Out</th><th>Time on site</th><th>Status</th><th>Task</th></tr></thead>
          <tbody>{rows.map((v) => (
            <tr key={v.visit_id}>
              <td style={{ whiteSpace: "nowrap" }}>{fmtT(v.checkin_at)}</td>
              <td>{v.worker_name || v.worker_id} <span className="small muted">{v.worker_id}</span></td>
              <td><Link href={mhHref(v.manhole_id)}>{v.manhole_id}</Link></td>
              <td style={{ whiteSpace: "nowrap" }}>{v.checkout_at ? hm(v.checkout_at) : "-"}</td>
              <td>{v.minutes_on_site} min</td>
              <td><VisitStatus v={v} /></td>
              <td className="small muted">{v.task_id || "-"}</td>
            </tr>))}</tbody></table></div>
      ) : <div className="small muted">No visits yet.</div>}
    </div>
  );
}

/** Where the cleaner's phone last was, with how exact it is. GPS often fails at a manhole. */
export function Where({ v }: { v: any }) {
  const lat = v.last_lat ?? v.checkin_lat, lon = v.last_lon ?? v.checkin_lon;
  if (lat == null || lon == null) return <span className="small muted">No phone location<br />(scanned QR = at {v.manhole_id})</span>;
  const acc = v.last_accuracy_m;
  const at = v.last_location_at || v.checkin_at;
  const mins = at ? Math.round((Date.now() - Date.parse(at)) / 60000) : null;
  const url = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;
  return (
    <span className="small" style={{ whiteSpace: "nowrap" }}>
      <a href={url} target="_blank" rel="noopener noreferrer">Map</a>
      {acc != null && <> · {acc > 100 ? `about ${acc >= 1000 ? (acc / 1000).toFixed(1) + " km" : Math.round(acc) + " m"}` : `±${Math.round(acc)} m`}</>}
      <br /><span className="muted">{mins == null ? "" : mins < 1 ? "just now" : `${mins} min ago`}{v.distance_m != null ? ` · ${Math.round(v.distance_m)} m from manhole` : ""}</span>
    </span>
  );
}

/** Pop-up when a cleaner signs up in the app, with Call and Block. */
export function SignupPopups({ workers, onBlock }: { workers: any[] | null; onBlock: (id: string) => Promise<void> }) {
  const seen = useRef<Set<string> | null>(null);
  const [pops, setPops] = useState<any[]>([]);
  useEffect(() => {
    if (!workers) return;
    if (!seen.current) {
      // First load: only sign-ups from the last 2 minutes pop up.
      seen.current = new Set(workers.filter((w) => !(w.created_at && Date.now() - Date.parse(w.created_at) < 120000)).map((w) => w.id));
    }
    const add = workers.filter((w) => !seen.current!.has(w.id) && w.source === "self_signup");
    workers.forEach((w) => seen.current!.add(w.id));
    if (!add.length) return;
    beep("info");
    setPops((x) => [...add, ...x].slice(0, 3));
  }, [workers]);
  if (!pops.length) return null;
  const close = (id: string) => setPops((x) => x.filter((p) => p.id !== id));
  return (
    <div className="visit-pops" style={{ bottom: "auto", top: 70 }} aria-live="polite">
      {pops.map((w) => (
        <div key={w.id} className="visit-pop" role="status">
          <div className="vp-head"><Icon name="users" size={16} /><b>New cleaner signed up</b><span className="spacer" />
            <button className="icon-btn" aria-label="Close" onClick={() => close(w.id)}>×</button></div>
          <div className="vp-body">
            <div><b>{w.name}</b> <span className="muted">({w.id})</span></div>
            <div>{w.phone} · {hm(w.created_at)}</div>
            <div className="small muted">Signed up in the app. Block it if you don&apos;t know this person.</div>
          </div>
          <div className="vp-foot">
            <a className="btn small" href={`tel:${w.phone}`}><Icon name="phone" size={14} />Call</a>
            <Wa phone={w.phone} />
            <button className="btn small danger" onClick={async () => { await onBlock(w.id); close(w.id); }}>Block</button>
            <Link className="btn small ghost" href="/workers/">Cleaners</Link>
          </div>
        </div>
      ))}
    </div>
  );
}

/** WhatsApp chat / call from the laptop (WhatsApp Web or the WhatsApp desktop app). */
export function Wa({ phone, text, small = true }: { phone?: string | null; text?: string; small?: boolean }) {
  if (!phone) return null;
  const d = phone.replace(/\D/g, "");
  const num = d.length === 10 ? "91" + d : d;
  const url = `https://wa.me/${num}${text ? "?text=" + encodeURIComponent(text) : ""}`;
  return <a className={"btn ghost wa" + (small ? " small" : "")} href={url} target="_blank" rel="noopener noreferrer" title="Open WhatsApp on this laptop"><Icon name="sms" size={14} />WhatsApp</a>;
}
