"use client";
import Link from "next/link";
import { CONFIG } from "@/lib/config";

export const SERIES = ["#257de0", "#f47230", "#00b894", "#6a4ce2"];
export const GAS: Record<string, [string, string]> = {
  mq136: ["MQ-136 (H₂S-sensitive)", SERIES[0]],
  mq7: ["MQ-7 (CO-sensitive)", SERIES[1]],
  mq4: ["MQ-4 (CH₄-sensitive)", SERIES[2]],
};
export const STATUS_COLOR: Record<string, string> = { no_alert: "#8a8f98", warning: "#e0a000", danger: "#dc3c3d", offline: "#4a4f57" };
const STATUS: Record<string, [string, string]> = {
  no_alert: ["◯", "No active alert"], info: ["ℹ", "Info"], warning: ["▲", "Warning"], danger: ["⛔", "Danger"],
  offline: ["⏻", "Offline"], open: ["●", "Open"], acknowledged: ["✓", "Acknowledged"], closed: ["–", "Closed"],
};
export const statusIcon = (s: string) => (STATUS[s] || ["?"])[0];
export const statusLabel = (s: string) => (STATUS[s] || ["", s])[1];

export function Chip({ s, label }: { s: string; label?: string }) {
  return <span className={`status ${s}`}>{statusIcon(s)} {label ?? statusLabel(s)}</span>;
}
export function PrioChip({ p }: { p?: string }) {
  if (!p) return <Chip s="info" label="Check" />;
  return <Chip s={p === "high" ? "danger" : p === "medium" ? "warning" : "info"} label={p} />;
}
export const SimTag = ({ x }: { x: any }) => (x && x.simulated ? <span className="tag-sim">SIMULATED</span> : null);

export const ALERT_TEXT: Record<string, string> = {
  gas_rise: "Gas trend rising (raw sensor)",
  water_rise: "Water level rising / high",
  water_stagnant: "Water not draining (stagnant)",
  gas_and_stagnant: "Gas trend up + water not draining",
  device_offline: "Device offline - no readings",
  low_battery: "Device battery low",
};
export const alertText = (a: any) => `${ALERT_TEXT[a.type] || a.type}${a.sensor ? " (" + String(a.sensor).toUpperCase() + ")" : ""}`;
export const TASK_TYPES: Record<string, string> = { cleaning: "Cleaning", device_maintenance: "Device maintenance", inspection: "Inspection" };

export const fmtT = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }) : "-";
export const fmtHM = (ms: number) => new Date(ms).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: false });
export function ago(iso?: string | null) {
  if (!iso) return "-";
  const s = Math.round((Date.now() - Date.parse(iso)) / 1000);
  if (s < 60) return s + " s ago";
  if (s < 3600) return Math.round(s / 60) + " min ago";
  if (s < 86400) return Math.round(s / 3600) + " h ago";
  return Math.round(s / 86400) + " d ago";
}
export function N({ v, d = 0 }: { v: any; d?: number }) {
  return v == null ? <span className="muted">no reading</span> : <>{Number(v).toFixed(d)}</>;
}
export const MhLink = ({ id }: { id: string }) => <Link href={`/manhole/?id=${encodeURIComponent(id)}`}>{id}</Link>;
export const mhHref = (id: string) => `/manhole/?id=${encodeURIComponent(id)}`;

export function Legend({ items }: { items: [string, string, boolean?][] }) {
  return (
    <div className="legend">
      {items.map(([l, c, dash]) => (
        <span key={l}>
          <i style={{ background: dash ? `repeating-linear-gradient(90deg,${c} 0 5px,transparent 5px 8px)` : c }} />
          {l}
        </span>
      ))}
    </div>
  );
}
export function Bar({ v, color }: { v: number; color?: string }) {
  return <div className="bar"><span style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: color }} /></div>;
}
export const Loading = ({ error }: { error?: string | null }) =>
  error ? <div className="card"><h2>Could not load</h2><p>{error}</p><p className="small muted">If the online backend was asleep, wait about a minute. It retries every 5 s.</p></div> : <p className="muted">Loading…</p>;
export const SAFETY = CONFIG.safetyLine;
