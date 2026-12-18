"use client";
// Small range meters that show a value on its full scale, with the team's warning / danger marks.
// Words are deliberately "Normal / Above warning / Above danger": never "safe".

export const ADC_MAX = 4095;
type Zone = "ok" | "warning" | "danger" | "none";
const ZONE_VAR: Record<Zone, string> = { ok: "var(--ok)", warning: "var(--warning)", danger: "var(--danger)", none: "var(--offline, #94A3B8)" };
export const ZONE_WORD: Record<Zone, string> = { ok: "Normal", warning: "Above warning", danger: "Above danger", none: "No data" };

function Track({ pct, zone, marks }: { pct: number; zone: Zone; marks: [number, Zone | "base"][] }) {
  return (
    <div className="meter-track">
      <span className="meter-fill" style={{ width: `${Math.max(2, Math.min(100, pct))}%`, background: ZONE_VAR[zone] }} />
      {marks.map(([p, z], i) => p > 0 && p < 100 && (
        <i key={i} className={"meter-mark " + z} style={{ left: `${p}%` }} />
      ))}
    </div>
  );
}

/** Gas meter: raw value on the sensor's full 0–4095 scale. Marks = this manhole's baseline, warning and danger levels. */
export function GasMeter({ v, base, lim, compact }: { v: number | null | undefined; base?: number | null; lim: { warning: number; danger: number }; compact?: boolean }) {
  if (v == null) return <span className="small muted">no reading</span>;
  const hasBase = base != null;
  const zone: Zone = !hasBase ? "ok" : v - base! >= lim.danger ? "danger" : v - base! >= lim.warning ? "warning" : "ok";
  const pc = (x: number) => (x / ADC_MAX) * 100;
  const marks: [number, Zone | "base"][] = hasBase ? [[pc(base!), "base"], [pc(base! + lim.warning), "warning"], [pc(base! + lim.danger), "danger"]] : [];
  return (
    <div className="meter" title={hasBase ? `Raw ${v} of ${ADC_MAX}. Usual level ${base}, warning at ${base! + lim.warning}, danger at ${base! + lim.danger}. Not ppm.` : `Raw ${v} of ${ADC_MAX}. Not ppm.`}>
      <div className="meter-top"><b>{v}</b><span className="muted">/ {ADC_MAX}</span>{!compact && hasBase && <span className={"meter-word " + zone}>{zone === "ok" ? "Normal" : zone === "warning" ? "Warning" : "Danger"}</span>}</div>
      <Track pct={pc(v)} zone={hasBase ? zone : "none"} marks={marks} />
    </div>
  );
}

/** Water meter: level on the manhole's depth, marks at the warning and danger fractions. */
export function WaterMeter({ cm, depth, frac }: { cm: number | null | undefined; depth: number; frac: { warning: number; danger: number } }) {
  if (cm == null || !depth) return <span className="small muted">no reading</span>;
  const pct = (cm / depth) * 100;
  const zone: Zone = cm >= frac.danger * depth ? "danger" : cm >= frac.warning * depth ? "warning" : "ok";
  return (
    <div className="meter" title={`${cm.toFixed(0)} of ${depth} cm depth. Warning at ${Math.round(frac.warning * depth)} cm, danger at ${Math.round(frac.danger * depth)} cm.`}>
      <div className="meter-top"><b>{Math.round(cm)}</b><span className="muted">/ {depth} cm</span><span className={"meter-word " + zone}>{Math.round(pct)}%</span></div>
      <Track pct={pct} zone={zone} marks={[[frac.warning * 100, "warning"], [frac.danger * 100, "danger"]]} />
    </div>
  );
}

/** Battery: 3.3 V (empty) to 4.2 V (full) for a single Li-ion cell. */
export function Battery({ v, low }: { v: number | null | undefined; low: number }) {
  if (v == null) return <span className="small muted">–</span>;
  const pct = Math.max(0, Math.min(100, ((v - 3.3) / (4.2 - 3.3)) * 100));
  const zone: Zone = v < low ? "warning" : "ok";
  return (
    <div className="batt" title={`${v.toFixed(2)} V. Low below ${low} V.`}>
      <span className="batt-body"><span style={{ width: `${pct}%`, background: ZONE_VAR[zone] }} /></span>
      <b>{Math.round(pct)}%</b>
    </div>
  );
}

/** Signal strength as 4 bars from RSSI in dBm. */
export function Signal({ dbm }: { dbm: number | null | undefined }) {
  if (dbm == null) return <span className="small muted">–</span>;
  const n = dbm > -60 ? 4 : dbm > -67 ? 3 : dbm > -80 ? 2 : 1;
  const word = ["", "Weak", "Fair", "Good", "Excellent"][n];
  return (
    <span className="sig" title={`${dbm} dBm`}>
      <span className="sig-bars">{[1, 2, 3, 4].map((i) => <i key={i} className={i <= n ? (n === 1 ? "on weak" : "on") : ""} style={{ height: 4 + i * 3 }} />)}</span>
      <b>{word}</b>
    </span>
  );
}

/** Key explaining the marks, shown once above a table. */
export function MeterKey() {
  return (
    <div className="meter-key small muted">
      <span><i className="meter-mark base" /> usual level for that manhole</span>
      <span><i className="meter-mark warning" /> warning</span>
      <span><i className="meter-mark danger" /> danger</span>
      <span>Gas bars use the full sensor range 0–4095 (raw, not ppm). Hover a bar for exact numbers.</span>
    </div>
  );
}
