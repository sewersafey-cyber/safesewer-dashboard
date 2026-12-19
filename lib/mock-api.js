// =====================================================================
// SafeSewer MOCK backend (runs inside the browser).
// EVERYTHING HERE IS SIMULATED. No real sensor data. No real deployment.
// It answers the same /api/v1 paths as the data contract, so the
// dashboard can switch to the real backend by setting apiBase.
// Readings are calculated from time, so history and live data agree.
// =====================================================================
import { CONFIG as CFG } from "./config";

export function createMock() {
  const L = CFG.limits;
  const GL = L.gas_rise_above_baseline_raw, WL = L.water_level_fraction_of_depth, SL = L.stagnant;
  const MIN = 60 * 1000, HOUR = 60 * MIN;
  const T0 = Date.now(); // page load time; history is relative to this

  // ---------- Manholes (all SIMULATED) ----------
  // Sewer flows: MH-PN-003 -> MH-PN-001 -> MH-PN-002 -> MH-PN-004
  const MANHOLES = [
    { id: "MH-PN-003", name: "FC Road lane", area: "Shivajinagar, Pune", lat: 18.5326, lon: 73.8443, depth_cm: 150, device_id: "SS-PN-003",
      downstream: "MH-PN-001", baseLevel: 24, gas: { mq136: 760, mq7: 430, mq4: 1150 }, lag: 0, rainTau: 14, fw: "0.3.0", batt: 3.96, rssi: -61 },
    { id: "MH-PN-001", name: "Upstream node", area: "Shivajinagar, Pune", lat: 18.5308, lon: 73.8474, depth_cm: 150, device_id: "SS-PN-001",
      downstream: "MH-PN-002", baseLevel: 28, gas: { mq136: 810, mq7: 455, mq4: 1240 }, lag: 2, rainTau: 15, fw: "0.3.0", batt: 3.92, rssi: -67 },
    { id: "MH-PN-002", name: "Downstream node", area: "Shivajinagar, Pune", lat: 18.5291, lon: 73.8492, depth_cm: 150, device_id: "SS-PN-002",
      downstream: "MH-PN-004", baseLevel: 31, gas: { mq136: 840, mq7: 470, mq4: 1310 }, lag: 4, rainTau: 16, fw: "0.3.0", batt: 3.88, rssi: -72 },
    { id: "MH-PN-004", name: "Station road", area: "Shivajinagar, Pune", lat: 18.5274, lon: 73.8515, depth_cm: 180, device_id: "SS-PN-004",
      downstream: null, baseLevel: 35, gas: { mq136: 790, mq7: 440, mq4: 1420 }, lag: 6, rainTau: 18, fw: "0.2.1", batt: 3.43, rssi: -84 },
  ];
  const byId = Object.fromEntries(MANHOLES.map((m) => [m.id, m]));
  MANHOLES.forEach((m) => { m.upstream = MANHOLES.filter((u) => u.downstream === m.id).map((u) => u.id); });

  // ---------- Event timeline ----------
  // Past events (fixed) + live scenario events (added from the demo panel).
  const events = [
    // Rain before cleaning: MH-PN-002 recovers slowly (partly blocked).
    { kind: "rain", start: T0 - 28 * HOUR, amp: 66, rise: 15, slow: { "MH-PN-002": 2.6 } },
    // Rain after cleaning: MH-PN-002 recovers normally.
    { kind: "rain", start: T0 - 12 * HOUR, amp: 64, rise: 15, slow: { "MH-PN-002": 1.1 } },
    // Methane bumps (raw MQ-4 response only).
    { kind: "gas", mh: "MH-PN-004", start: T0 - 15 * HOUR, dur: 50, sensor: "mq4", add: 1100 },
    { kind: "gas", mh: "MH-PN-002", start: T0 - 26 * HOUR, dur: 70, sensor: "mq4", add: 500 },
    { kind: "gas", mh: "MH-PN-002", start: T0 - 26 * HOUR, dur: 70, sensor: "mq136", add: 350 },
  ];
  let scenario = { name: "normal", started_at: new Date(T0).toISOString() };
  let offline = {}; // manhole id -> time it went offline

  // ---------- helpers ----------
  function rnd(seed) { const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); }
  function noise(mhIdx, t, k) { return rnd(mhIdx * 1000 + Math.floor(t / 30000) * 7 + k) * 2 - 1; }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const iso = (t) => new Date(t).toISOString();
  const round1 = (v) => Math.round(v * 10) / 10;
  function pulse(x, rise, tau) { // minutes
    if (x < 0) return 0;
    if (x < rise) return x / rise;
    return Math.exp(-(x - rise) / tau);
  }

  // ---------- the physics-ish model (simple, for demo only) ----------
  function levelAt(m, t) {
    const i = MANHOLES.indexOf(m);
    const hourOfDay = new Date(t).getHours() + new Date(t).getMinutes() / 60;
    // morning and evening household flow
    let lv = m.baseLevel + 6 * Math.exp(-((hourOfDay - 8) ** 2) / 4) + 5 * Math.exp(-((hourOfDay - 20) ** 2) / 5);
    for (const e of events) {
      if (e.kind === "rain") {
        const x = (t - e.start) / MIN - m.lag * (e.lagScale || 1);
        const tau = m.rainTau * ((e.slow && e.slow[m.id]) || 1);
        lv += e.amp * pulse(x, e.rise, tau);
      } else if (e.kind === "blockage") {
        const x = (t - e.start) / MIN;
        if (e.mh === m.id && x > 0) lv += Math.min(x * 6, m.depth_cm * 0.84 - m.baseLevel);
        // water backs up into the upstream manhole a few minutes later
        if (byId[e.mh].upstream.includes(m.id) && x > 6) lv += Math.min((x - 6) * 0.9, 45);
        if (byId[e.mh].downstream === m.id && x > 0) lv -= Math.min(x * 0.4, 12);
      }
    }
    lv += noise(i, t, 1) * 0.8;
    return clamp(lv, 0, m.depth_cm - 5);
  }

  function stagnantFactor(m, t) {
    // gas builds up while water is held high (blockage)
    let f = 0;
    for (const e of events) if (e.kind === "blockage" && e.mh === m.id) f = Math.max(f, clamp((t - e.start) / MIN - 5, 0, 30) / 30);
    return f;
  }

  function gasAt(m, t, sensor) {
    const i = MANHOLES.indexOf(m);
    let v = m.gas[sensor] * (1 + noise(i, t, sensor.length) * 0.03);
    const hum = 75 + 10 * Math.sin(t / (6 * HOUR));
    v *= 1 + (hum - 75) * 0.002;
    for (const e of events) {
      if (e.kind === "gas" && e.mh === m.id && e.sensor === sensor) {
        const x = (t - e.start) / MIN;
        if (x > 0) {
          const up = clamp(x / (e.dur ? Math.min(4, e.dur / 3) : 3), 0, 1);
          const down = e.dur ? clamp(1 - (x - e.dur) / 15, 0, 1) : 1;
          v += e.add * Math.min(up, down);
        }
      }
    }
    const s = stagnantFactor(m, t);
    if (sensor === "mq136") v += s * 1250;
    if (sensor === "mq4") v += s * 1150;
    if (sensor === "mq7") v += s * 150;
    return Math.round(clamp(v, 0, 4095));
  }

  function readingAt(m, t) {
    const i = MANHOLES.indexOf(m);
    const seq = Math.floor((t - (T0 - 48 * HOUR)) / 30000);
    const level = levelAt(m, t);
    // MH-PN-003 ultrasonic misses about 1 in 40 readings (shows sensor health)
    const usFail = m.id === "MH-PN-003" && rnd(seq * 3 + 11) < 0.025;
    const temp = 27 + 2.5 * Math.sin((t / HOUR - 9) * Math.PI / 12) + noise(i, t, 9) * 0.3;
    const rh = 78 + 8 * Math.sin(t / (6 * HOUR)) + noise(i, t, 10) * 1.5;
    const water_level_cm = usFail ? null : round1(level);
    return {
      device_id: m.device_id,
      manhole_id: m.id,
      seq,
      ts: iso(t),
      simulated: true,
      fw: m.fw,
      gas_raw: { mq136: gasAt(m, t, "mq136"), mq7: gasAt(m, t, "mq7"), mq4: gasAt(m, t, "mq4") },
      gas_warm: true,
      water_distance_cm: usFail ? null : round1(m.depth_cm - level),
      water_level_cm,
      temp_c: round1(temp),
      rh_pct: round1(clamp(rh, 30, 99)),
      gps: { lat: m.lat, lon: m.lon, fix: true },
      battery_v: Math.round((m.batt - (t - T0) / HOUR * 0.001) * 100) / 100,
      rssi_dbm: Math.round(m.rssi + noise(i, t, 12) * 3),
      uptime_s: Math.floor((t - (T0 - 50 * HOUR - i * 3 * HOUR)) / 1000),
    };
  }

  function isOffline(m, t) { return offline[m.id] != null && t >= offline[m.id]; }
  function lastSeen(m, now) { return isOffline(m, now) ? offline[m.id] : now - (now % 30000); }

  function series(m, from, to, stepMs) {
    const out = [];
    const end = Math.min(to, lastSeen(m, Date.now()));
    for (let t = Math.ceil(from / stepMs) * stepMs; t <= end; t += stepMs) out.push(readingAt(m, t));
    return out;
  }
  function stepFor(from, to) {
    const span = to - from;
    if (span <= 2 * HOUR) return 30000;
    if (span <= 12 * HOUR) return 2 * MIN;
    return 5 * MIN;
  }

  // ---------- alert rules (fixed limits from config) ----------
  function evalRules(m, t) {
    const r = readingAt(m, t);
    const found = [];
    for (const s of ["mq136", "mq7", "mq4"]) {
      const rise = r.gas_raw[s] - m.gas[s];
      if (rise >= GL[s].danger) found.push(["gas_rise", "danger", s]);
      else if (rise >= GL[s].warning) found.push(["gas_rise", "warning", s]);
    }
    const lv = r.water_level_cm;
    if (lv != null) {
      if (lv >= WL.danger * m.depth_cm) found.push(["water_rise", "danger"]);
      else if (lv >= WL.warning * m.depth_cm) found.push(["water_rise", "warning"]);
      // stagnant: high and not moving for N minutes
      const minLv = SL.min_level_fraction * m.depth_cm;
      if (lv >= minLv) {
        let lo = lv, hi = lv;
        for (let k = 1; k <= SL.window_min; k += 2) { const v = levelAt(m, t - k * MIN); lo = Math.min(lo, v); hi = Math.max(hi, v); }
        if (hi - lo <= SL.max_change_cm && levelAt(m, t - SL.window_min * MIN) >= minLv) {
          const gasHigh = ["mq136", "mq7", "mq4"].some((s) => r.gas_raw[s] - m.gas[s] >= GL[s].warning);
          found.push(gasHigh ? ["gas_and_stagnant", "danger"] : ["water_stagnant", "warning"]);
        }
      }
    }
    if (r.battery_v != null && r.battery_v < L.low_battery_v) found.push(["low_battery", "info"]);
    // keep the highest level per type
    const best = {};
    const rank = { info: 0, warning: 1, danger: 2 };
    for (const [type, level, sensor] of found) if (!best[type] || rank[level] > rank[best[type].level]) best[type] = { type, level, sensor };
    return Object.values(best);
  }

  let alertSeq = 100;
  const alerts = [];
  const audit = [];
  function logAudit(actor, action, target, detail) { audit.unshift({ ts: iso(Date.now()), actor, action, target, detail: detail || "" }); }

  function raise(m, a, t, history) {
    const open = alerts.find((x) => x.manhole_id === m.id && x.type === a.type && x.status !== "closed");
    if (open) {
      const rank = { info: 0, warning: 1, danger: 2 };
      if (rank[a.level] > rank[open.level]) { open.level = a.level; open.message_key = `alert.${a.type}.${a.level}`; open.updated_at = iso(t); }
      open.last_seen_at = iso(t);
      return;
    }
    alerts.unshift({
      id: "AL-" + String(++alertSeq).padStart(6, "0"),
      manhole_id: m.id,
      type: a.type,
      level: a.level,
      message_key: `alert.${a.type}.${a.level}`,
      sensor: a.sensor || null,
      created_at: iso(t),
      last_seen_at: iso(t),
      status: "open",
      acknowledged_by: null,
      simulated: true,
    });
    if (!history) logAudit("system", "alert_raised", m.id, `${a.type} (${a.level})`);
  }
  function closeCleared(m, active, t, history) {
    for (const x of alerts) {
      if (x.manhole_id !== m.id || x.status === "closed" || x.type === "device_offline") continue;
      if (active.some((a) => a.type === x.type)) continue;
      x.condition_cleared_at = x.condition_cleared_at || iso(t);
      // History: a supervisor acknowledged it then. Live: closes only after someone acknowledges it.
      if (history) { x.status = "closed"; x.acknowledged_by = "supervisor-demo"; }
      else if (x.status === "acknowledged") { x.status = "closed"; logAudit("system", "alert_closed", x.id, "condition cleared after acknowledgement"); }
    }
  }

  // Build past alerts once from 48 h of simulated history.
  for (let t = T0 - 48 * HOUR; t <= T0; t += 2 * MIN) {
    for (const m of MANHOLES) { const act = evalRules(m, t); act.forEach((a) => raise(m, a, t, true)); closeCleared(m, act, t, true); }
  }
  alerts.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  logAudit("system", "mock_started", "-", "Simulated backend started in the browser");

  let lastEval = 0;
  function tick() {
    const real = Date.now();
    if (real - lastEval < 4000) return;
    lastEval = real;
    const now = real - (real % 30000); // same 30 s grid as the readings
    for (const m of MANHOLES) {
      if (isOffline(m, now)) {
        if ((now - offline[m.id]) / 1000 > L.offline_after_s) raise(m, { type: "device_offline", level: "warning" }, now, false);
        continue;
      }
      const act = evalRules(m, now);
      act.forEach((a) => raise(m, a, now, false));
      closeCleared(m, act, now, false);
    }
    for (const x of alerts) if (x.type === "device_offline" && x.status !== "closed" && !isOffline(byId[x.manhole_id], now)) {
      x.condition_cleared_at = x.condition_cleared_at || iso(now);
      if (x.status === "acknowledged") x.status = "closed";
    }
  }

  // ---------- workers, tasks, emergencies ----------
  const workers = [
    { id: "WK-001", name: "Demo cleaner 1", phone: "+91-90000-00001", lang: "mr", supervisor_phone: "+91-90000-00099" },
    { id: "WK-002", name: "Demo cleaner 2", phone: "+91-90000-00002", lang: "hi", supervisor_phone: "+91-90000-00099" },
    { id: "WK-003", name: "Demo technician", phone: "+91-90000-00003", lang: "en", supervisor_phone: "+91-90000-00099" },
  ];
  let taskSeq = 3;
  const tasks = [
    { id: "TK-0001", manhole_id: "MH-PN-002", type: "cleaning", title_key: "task.cleaning", status: "done", due_at: iso(T0 - 21 * HOUR), done_at: iso(T0 - 20 * HOUR), worker_id: "WK-001", assigned_by: "supervisor-demo", note: "Desilting after slow drainage (simulated)" },
    { id: "TK-0002", manhole_id: "MH-PN-004", type: "device_maintenance", title_key: "task.device_maintenance", status: "assigned", due_at: iso(T0 + 20 * HOUR), worker_id: "WK-003", assigned_by: "supervisor-demo", note: "Replace battery on SS-PN-004" },
    { id: "TK-0003", manhole_id: "MH-PN-003", type: "inspection", title_key: "task.inspection", status: "accepted", due_at: iso(T0 + 6 * HOUR), worker_id: "WK-002", assigned_by: "supervisor-demo", note: "Check ultrasonic sensor (missed readings)" },
  ];
  const emergencies = [];
  const checkins = [
    { worker_id: "WK-001", manhole_id: "MH-PN-002", task_id: "TK-0001", ts: iso(T0 - 21 * HOUR), lat: 18.5291, lon: 73.8492 },
  ];
  logAudit("WK-001", "task_done", "TK-0001", "Cleaning at MH-PN-002 (simulated)");

  // ---------- DRP / SHI (ILLUSTRATIVE - real logic is in the DRP/SHI module) ----------
  // Formulas from SafeSewer.pdf section 3-4. Numbers are from simulated data only.
  const BASELINE_RECOVERY_MIN = { "MH-PN-001": 38, "MH-PN-002": 40, "MH-PN-003": 36, "MH-PN-004": 44 };
  const R_CRITICAL = 3;

  function recoveryEvents(m, from, to) {
    // find rises of >20 cm above the level 20 min before, then time to come back within 5 cm
    const out = [];
    let t = from;
    while (t < to) {
      const before = levelAt(m, t - 20 * MIN);
      if (levelAt(m, t) - before > 20) {
        let peakT = t, peak = levelAt(m, t);
        let k = t;
        while (k < to && levelAt(m, k + MIN) >= levelAt(m, k) - 0.5) { k += MIN; if (levelAt(m, k) > peak) { peak = levelAt(m, k); peakT = k; } }
        let r = peakT;
        while (r < to && levelAt(m, r) > before + 5) r += MIN;
        out.push({ start: iso(t), peak_at: iso(peakT), peak_level_cm: round1(peak), start_level_cm: round1(before),
          recovered: r < to, recovery_min: r < to ? Math.round((r - peakT) / MIN) : null });
        t = r + 30 * MIN;
      } else t += 5 * MIN;
    }
    return out;
  }

  // Output follows Rushikesh's analytics/SCORES_CONTRACT.md (drp-shi-0.1).
  const DISCLAIMER = "SHI and DRP describe drainage condition for maintenance planning only. They are not a safety signal.";
  function scores(m) {
    const now = Date.now();
    const head = { manhole_id: m.id, computed_at: iso(now), method_version: "mock-illustrative", simulated: true,
      window: { from: iso(now - 30 * HOUR), to: iso(now) }, disclaimer_key: "scores.not_a_safety_signal", disclaimer: DISCLAIMER };
    if (isOffline(m, now)) return { ...head, drp: { status: "insufficient_data", score: null }, shi: { status: "insufficient_data", score: null, reasons: [{ key: "shi.reason.stale", text: "No recent readings from this manhole" }] } };
    const evs = recoveryEvents(m, now - 30 * HOUR, now);
    const last = evs[evs.length - 1];
    const usual = BASELINE_RECOVERY_MIN[m.id];
    let drp;
    if (!last) drp = { status: "no_event", score: null, baseline_level_cm: m.baseLevel };
    else {
      const elapsed = last.recovered ? last.recovery_min : Math.round((now - Date.parse(last.peak_at)) / 60000);
      const R = Math.round((elapsed / usual) * 100) / 100;
      const score = Math.round(100 * clamp((R - 1) / (R_CRITICAL - 1), 0, 1));
      drp = { status: "ok", score, baseline_level_cm: last.start_level_cm, latest_event: {
        start: last.start, peak_at: last.peak_at, peak_level_cm: last.peak_level_cm, baseline_level_cm: last.start_level_cm,
        rise_cm: round1(last.peak_level_cm - last.start_level_cm), recovery_status: last.recovered ? "recovered" : "not_recovered",
        recovery_min: last.recovered ? last.recovery_min : null, elapsed_since_peak_min: elapsed, usual_recovery_min: usual,
        recovery_ratio: R, ratio_is_lower_bound: !last.recovered, drp: score, drp_status: "all_past_events" } };
    }
    const r = readingAt(m, now);
    const lastHour = series(m, now - HOUR, now, 30000);
    const missing = lastHour.filter((x) => x.water_level_cm == null).length / Math.max(1, lastHour.length);
    if (r.water_level_cm == null && missing > 0.5) return { ...head, drp, shi: { status: "insufficient_data", score: null, reasons: [{ key: "shi.reason.missing_data", text: "Too many missing water readings" }] } };
    const lv = r.water_level_cm ?? levelAt(m, now);
    const W = Math.round(100 * clamp((lv - m.baseLevel - 10) / (WL.danger * m.depth_cm - m.baseLevel - 10), 0, 1));
    const D = drp.status === "ok" ? drp.score : 0;
    const O = Math.round(100 * clamp(lv / (m.depth_cm * 0.8), 0, 1));
    const Q = Math.round(clamp(missing * 300 + (r.battery_v < L.low_battery_v ? 20 : 0) + (r.rssi_dbm < -80 ? 10 : 0), 0, 100));
    const reasons = [];
    const ev = drp.latest_event;
    if (ev && ev.recovery_status === "not_recovered" && ev.recovery_ratio > 1) reasons.push({ key: "shi.reason.not_drained", text: `Water has not drained back to normal after ${ev.elapsed_since_peak_min} min (usually about ${usual} min)` });
    else if (ev && ev.recovery_ratio >= 1.5) reasons.push({ key: "shi.reason.slow_recovery", text: `Last drain-down took ${ev.recovery_min} min (usually about ${usual} min)` });
    if (W > 30) reasons.push({ key: "shi.reason.normal_level_up", text: `Water level ${lv} cm is above its usual level (${m.baseLevel} cm)` });
    if (O > 60) reasons.push({ key: "shi.reason.overflow_risk", text: "Water is close to the top of the manhole" });
    if (r.battery_v < L.low_battery_v || r.rssi_dbm < -80) reasons.push({ key: "shi.reason.missing_data", text: "Device battery or signal is weak, so readings may drop" });
    if (missing > 0) reasons.push({ key: "shi.reason.missing_data", text: `${Math.round(missing * 100)}% of water readings missing in the last hour` });
    const shi = { status: "ok", score: Math.round((100 - (0.35 * W + 0.30 * D + 0.20 * O + 0.15 * Q)) * 10) / 10,
      components: { water_abnormality: W, drainage_recovery: D, overflow_risk: O, data_quality_penalty: Q },
      weights: { water_abnormality: 0.35, drainage_recovery: 0.30, overflow_risk: 0.20, data_quality_penalty: 0.15 }, reasons };
    return { ...head, drp, shi };
  }

  // ---------- network: which manhole changed first ----------
  function firstChange(lookbackH) {
    const now = Date.now();
    const look = (lookbackH || 3) * HOUR;
    function changeTimes(m, from, to) {
      const times = [];
      for (let t = from; t <= Math.min(to, lastSeen(m, now)); t += MIN) {
        const ref = levelAt(m, t - 30 * MIN);
        const d = levelAt(m, t) - ref;
        const g4 = gasAt(m, t, "mq4") / m.gas.mq4, g1 = gasAt(m, t, "mq136") / m.gas.mq136;
        if (Math.abs(d) > 8) times.push({ t, metric: "water_level", delta: round1(d), unit: "cm" });
        else if (g1 > 1.3) times.push({ t, metric: "mq136_raw", delta: Math.round((g1 - 1) * 100), unit: "% vs baseline" });
        else if (g4 > 1.3) times.push({ t, metric: "mq4_raw", delta: Math.round((g4 - 1) * 100), unit: "% vs baseline" });
      }
      return times;
    }
    for (const span of [look, 48 * HOUR]) {
      const from = now - span;
      const all = MANHOLES.map((m) => ({ m, ch: changeTimes(m, from, now) }));
      const latest = Math.max(...all.map((x) => (x.ch.length ? x.ch[x.ch.length - 1].t : -Infinity)));
      if (!isFinite(latest)) continue;
      // walk back to where this event started (changes within 45 min of each other)
      let start = latest;
      const allTimes = all.flatMap((x) => x.ch.map((c) => c.t)).sort((a, b) => b - a);
      for (const t of allTimes) if (t <= start && start - t <= 45 * MIN) start = t;
      const order = all.map(({ m, ch }) => {
        const c = ch.find((c) => c.t >= start && c.t <= latest);
        return c ? { manhole_id: m.id, first_change_at: iso(c.t), metric: c.metric, delta: c.delta, unit: c.unit } : { manhole_id: m.id, first_change_at: null };
      }).sort((a, b) => (a.first_change_at || "9") < (b.first_change_at || "9") ? -1 : 1);
      return { simulated: true, event_window: { from: iso(start), to: iso(latest) }, first: order[0].manhole_id, order,
        links: MANHOLES.filter((m) => m.downstream).map((m) => ({ from: m.id, to: m.downstream })),
        note: "Order of first change only. It suggests where a problem may start. It does not prove the cause." };
    }
    return { simulated: true, event_window: null, first: null, order: [], links: MANHOLES.filter((m) => m.downstream).map((m) => ({ from: m.id, to: m.downstream })) };
  }

  // ---------- methane (MQ-4 raw, indicative only) ----------
  function methaneEvents() {
    const now = Date.now(), out = [];
    for (const m of MANHOLES) {
      let cur = null;
      for (const r of series(m, now - 48 * HOUR, now, 2 * MIN)) {
        const v = r.gas_raw.mq4;
        if (v - m.gas.mq4 >= GL.mq4.warning) {
          if (!cur) cur = { manhole_id: m.id, started_at: r.ts, ended_at: null, peak_mq4_raw: v, baseline_mq4_raw: m.gas.mq4, simulated: true };
          cur.peak_mq4_raw = Math.max(cur.peak_mq4_raw, v);
        } else if (cur) { cur.ended_at = r.ts; out.push(cur); cur = null; }
      }
      if (cur) out.push(cur);
    }
    out.sort((a, b) => (a.started_at < b.started_at ? 1 : -1)).forEach((e, i) => (e.id = out.length - i));
    return out;
  }
  function methaneHotspots(hours) {
    const now = Date.now(), since = now - hours * HOUR, evs = methaneEvents();
    const ranking = MANHOLES.map((m) => {
      const v = series(m, since, now, 5 * MIN).map((r) => r.gas_raw.mq4);
      if (!v.length) return null;
      const mean = v.reduce((a, b) => a + b, 0) / v.length;
      return { manhole_id: m.id, mean_rise_raw: round1(mean - m.gas.mq4), max_rise_raw: Math.max(...v) - m.gas.mq4,
        events: evs.filter((e) => e.manhole_id === m.id && Date.parse(e.started_at) >= since).length, baseline_raw: m.gas.mq4, simulated: true };
    }).filter(Boolean).sort((a, b) => b.events - a.events || b.mean_rise_raw - a.mean_rise_raw);
    ranking.forEach((r, i) => (r.rank = i + 1));
    return { hours, ranking, note: "Indicative only. Raw MQ-4 sensor trend (ADC counts), not methane concentration." };
  }

  // ---------- before / after ----------
  function summarize(m, from, to) {
    const s = series(m, from, to, 2 * MIN);
    const lv = s.map((r) => r.water_level_cm).filter((v) => v != null);
    const avg = (a) => (a.length ? round1(a.reduce((x, y) => x + y, 0) / a.length) : null);
    const ev = recoveryEvents(m, from, to);
    const rec = ev.filter((e) => e.recovered).map((e) => e.recovery_min);
    return {
      from: iso(from), to: iso(to), readings: s.length,
      water_level_avg_cm: avg(lv), water_level_peak_cm: lv.length ? round1(Math.max(...lv)) : null,
      minutes_above_warning: lv.filter((v) => v >= WL.warning * m.depth_cm).length * 2,
      recovery_events: ev.length, recovery_min_avg: rec.length ? Math.round(rec.reduce((a, b) => a + b, 0) / rec.length) : null,
      recovery_not_achieved: ev.filter((e) => !e.recovered).length,
      mq136_avg_raw: Math.round(avg(s.map((r) => r.gas_raw.mq136)) || 0),
      mq7_avg_raw: Math.round(avg(s.map((r) => r.gas_raw.mq7)) || 0),
      mq4_avg_raw: Math.round(avg(s.map((r) => r.gas_raw.mq4)) || 0),
    };
  }

  // ---------- devices ----------
  function devices() {
    const now = Date.now();
    return MANHOLES.map((m) => {
      const off = isOffline(m, now);
      const seen = lastSeen(m, now);
      const r = readingAt(m, seen);
      const last24 = series(m, now - 24 * HOUR, now, 30000);
      const usMiss = last24.filter((x) => x.water_level_cm == null).length;
      const expected = Math.floor(24 * HOUR / 30000);
      return {
        id: m.device_id, manhole_id: m.id, simulated: true, fw: m.fw,
        online: !(off && (now - seen) / 1000 > L.offline_after_s),
        last_seen: iso(seen), battery_v: r.battery_v, rssi_dbm: r.rssi_dbm, uptime_s: r.uptime_s, gas_warm: r.gas_warm,
        readings_24h: last24.length, missed_readings: Math.max(0, expected - last24.length),
        sensors: {
          mq136: "ok", mq7: "ok", mq4: "ok",
          ultrasonic: usMiss > 0 ? `missed ${usMiss} of ${last24.length}` : "ok",
          aht20: "ok", gps: r.gps.fix ? "fix" : "no fix",
        },
      };
    });
  }

  // ---------- suggestions (rule based) ----------
  function suggestions(mid) {
    const out = [];
    const list = mid ? [byId[mid]] : MANHOLES;
    const devs = devices();
    for (const m of list) {
      if (!m) continue;
      const sc = scores(m), d = devs.find((x) => x.manhole_id === m.id);
      const open = alerts.filter((a) => a.manhole_id === m.id && a.status !== "closed");
      if (open.some((a) => a.type === "gas_and_stagnant" || a.type === "water_stagnant"))
        out.push({ manhole_id: m.id, key: "suggest.rule", priority: "high", rule: "stagnant_water", text: "Water is held high and not draining. Plan a blockage inspection from the surface (mechanical rodding / jetting)." });
      if (open.some((a) => a.type === "gas_rise"))
        out.push({ manhole_id: m.id, key: "suggest.rule", priority: "high", rule: "gas_trend", text: "Gas trend is up. Keep the manhole closed. Before any work, ventilate and check with a certified multi-gas detector." });
      const ev = sc.drp.latest_event;
      if (ev && ev.recovery_status === "recovered" && sc.drp.score >= 40)
        out.push({ manhole_id: m.id, key: "suggest.rule", priority: "medium", rule: "slow_recovery", text: `Drainage recovered ${ev.recovery_ratio}x slower than its usual profile. Schedule desilting check.` });
      if (ev && ev.recovery_status === "not_recovered" && ev.recovery_ratio >= 1)
        out.push({ manhole_id: m.id, key: "suggest.rule", priority: "high", rule: "no_recovery", text: "Water has not returned to its normal band after the last rise. Inspect for blockage." });
      if (d && d.battery_v < L.low_battery_v) out.push({ manhole_id: m.id, key: "suggest.rule", priority: "medium", rule: "battery", text: `Battery ${d.battery_v} V is below ${L.low_battery_v} V. Replace or charge the battery.` });
      if (d && !d.online) out.push({ manhole_id: m.id, key: "suggest.rule", priority: "high", rule: "offline", text: "Device is offline. Check power and WiFi. No readings means no warnings for this manhole." });
      if (d && d.sensors.ultrasonic !== "ok") out.push({ manhole_id: m.id, key: "suggest.rule", priority: "low", rule: "sensor_health", text: `Ultrasonic sensor ${d.sensors.ultrasonic} readings. Clean the sensor face and check the wiring.` });
      if (d && d.rssi_dbm < -80) out.push({ manhole_id: m.id, key: "suggest.rule", priority: "low", rule: "signal", text: `Weak signal (${d.rssi_dbm} dBm). Consider moving the antenna or hotspot.` });
    }
    const rank = { high: 0, medium: 1, low: 2 };
    out.sort((a, b) => rank[a.priority] - rank[b.priority]);
    if (!out.length) out.push({ manhole_id: mid, key: "suggest.none", text: "No issues found by the rules. Keep routine inspection." });
    return { manhole_id: mid, suggestions: out, safety: CFG.safetyLine, note: "Rule-based suggestions to help planning. Not an instruction to enter." };
  }

  // ---------- manhole summary ----------
  function manholeSummary(m) {
    const now = Date.now();
    const off = isOffline(m, now);
    const latest = readingAt(m, lastSeen(m, now));
    const open = alerts.filter((a) => a.manhole_id === m.id && a.status !== "closed");
    let status = "no_alert";
    if (open.some((a) => a.level === "warning")) status = "warning";
    if (open.some((a) => a.level === "danger")) status = "danger";
    if (off && (now - offline[m.id]) / 1000 > L.offline_after_s) status = "offline";
    const sc = scores(m);
    return {
      id: m.id, name: m.name, area: m.area, lat: m.lat, lon: m.lon, depth_cm: m.depth_cm, device_id: m.device_id, simulated: true,
      upstream: m.upstream, downstream: m.downstream ? [m.downstream] : [],
      latest, status, open_alerts: open.length, last_seen: iso(lastSeen(m, now)),
      gas_baseline_raw: { mq136: m.gas.mq136, mq7: m.gas.mq7, mq4: m.gas.mq4 },
      shi_score: sc.shi.status === "insufficient_data" ? null : sc.shi.score, drp_score: sc.drp.status === "ok" ? sc.drp.score : null,
    };
  }

  // ---------- scenarios ----------
  function startScenario(name) {
    const now = Date.now();
    // clear previous live events
    for (let i = events.length - 1; i >= 0; i--) if (events[i].live) events.splice(i, 1);
    offline = {};
    if (name === "rain_surge") events.push({ live: true, kind: "rain", start: now, amp: 80, rise: 3, lagScale: 0.6, slow: { "MH-PN-002": 0.4, "MH-PN-001": 0.4, "MH-PN-003": 0.4, "MH-PN-004": 0.4 } });
    // Starts 35 min into the blockage so the demo video stays short (stated on screen).
    if (name === "blockage") events.push({ live: true, kind: "blockage", mh: "MH-PN-002", start: now - 35 * MIN });
    if (name === "gas_rise") {
      events.push({ live: true, kind: "gas", mh: "MH-PN-001", start: now, dur: 0, sensor: "mq136", add: 1150 });
      events.push({ live: true, kind: "gas", mh: "MH-PN-001", start: now + 60000, dur: 0, sensor: "mq4", add: 600 });
      events.push({ live: true, kind: "gas", mh: "MH-PN-001", start: now, dur: 0, sensor: "mq7", add: 180 });
    }
    if (name === "node_offline") offline["MH-PN-002"] = now;
    scenario = { name, started_at: iso(now) };
    logAudit(currentUser ? currentUser.username : "demo-admin", "scenario_started", "simulator", name);
    lastEval = 0;
    return { ok: true, scenario };
  }

  // ---------- router ----------
  function parse(path) {
    const [p, q] = path.split("?");
    return { p, q: Object.fromEntries(new URLSearchParams(q || "")) };
  }
  function notFound() { const e = new Error("Not found"); e.status = 404; throw e; }

  // ---------- demo login (SIMULATOR ONLY, not real security) ----------
  const USERS = [
    { id: "U-ADMIN", username: "admin", password: "admin123", name: "Demo admin", role: "admin" },
    { id: "U-SUP", username: "supervisor", password: "super123", name: "Demo supervisor", role: "supervisor" },
  ];
  const STAFF = ["admin", "supervisor"];
  let currentUser = null;
  function httpError(status, msg) { const e = new Error(msg); e.status = status; throw e; }
  const userOut = (u) => ({ id: u.id, name: u.name, role: u.role, username: u.username });

  async function handle(method, path, body, token) {
    tick();
    const { p, q } = parse(path);
    if (method === "POST" && p === "/auth/admin/login") {
      const u = USERS.find((x) => x.username === (body && body.username) && x.password === (body && body.password));
      if (!u) httpError(401, "Wrong username or password");
      logAudit(u.username, "login", "dashboard", "");
      return { token: "mock." + u.id, user: userOut(u) };
    }
    if (p !== "/config/limits") {
      const u = USERS.find((x) => token === "mock." + x.id);
      if (!u) httpError(401, "Please log in");
      currentUser = u;
      if (method === "GET" && p === "/auth/me") return userOut(u);
      if (!STAFF.includes(u.role)) httpError(403, "Staff only");
    }
    const now = Date.now();
    let mm;
    if (method === "GET" && p === "/manholes") return MANHOLES.map(manholeSummary);
    if ((mm = p.match(/^\/manholes\/([^/]+)$/)) && method === "GET") { const m = byId[mm[1]] || notFound(); return manholeSummary(m); }
    if ((mm = p.match(/^\/manholes\/([^/]+)\/readings$/))) {
      const m = byId[mm[1]] || notFound();
      const from = q.from ? Date.parse(q.from) : now - 6 * HOUR, to = q.to ? Date.parse(q.to) : now;
      return { manhole_id: m.id, simulated: true, step_s: stepFor(from, to) / 1000, readings: series(m, from, to, stepFor(from, to)) };
    }
    if ((mm = p.match(/^\/manholes\/([^/]+)\/scores$/)) && method === "GET") return scores(byId[mm[1]] || notFound());
    if (method === "GET" && p === "/alerts") {
      let a = alerts;
      if (q.status) a = a.filter((x) => x.status === q.status);
      if (q.manhole_id) a = a.filter((x) => x.manhole_id === q.manhole_id);
      return a.slice(0, Number(q.limit) || 500);
    }
    if ((mm = p.match(/^\/alerts\/([^/]+)\/ack$/)) && method === "POST") {
      const a = alerts.find((x) => x.id === mm[1]) || notFound();
      if (a.status === "open") { a.status = a.condition_cleared_at ? "closed" : "acknowledged"; a.acknowledged_by = currentUser ? currentUser.username : "admin"; a.acknowledged_at = iso(now); }
      logAudit(a.acknowledged_by, "alert_acknowledged", a.id, `${a.manhole_id} ${a.type}`);
      return a;
    }
    if (method === "GET" && p === "/network/first-change") return firstChange(Number(q.hours) || 3);
    if (method === "GET" && p === "/methane/hotspots") return methaneHotspots(Number(q.hours) || 24);
    if (method === "GET" && p === "/methane/events") return { note: "Raw MQ-4 trend events, not methane concentration.", events: methaneEvents() };
    if (method === "GET" && p === "/compare") {
      const m = byId[q.manhole_id] || notFound();
      const [bf, bt] = (q.before || "").split("/").map(Date.parse);
      const [af, at] = (q.after || "").split("/").map(Date.parse);
      return { manhole_id: m.id, simulated: true, before: summarize(m, bf, bt), after: summarize(m, af, at) };
    }
    if (method === "GET" && p === "/devices") return devices();
    if (method === "GET" && p === "/audit") return audit.slice(0, 300);
    if (method === "GET" && p === "/suggestions") { if (!byId[q.manhole_id]) notFound(); return suggestions(q.manhole_id); }
    if (method === "GET" && p === "/workers") return workers;
    if ((mm = p.match(/^\/workers\/([^/]+)$/))) return workers.find((w) => w.id === mm[1]) || notFound();
    if (method === "GET" && p === "/tasks") return tasks.filter((t) => (!q.worker_id || t.worker_id === q.worker_id) && (!q.manhole_id || t.manhole_id === q.manhole_id));
    if (method === "POST" && p === "/tasks") {
      const t = { id: "TK-" + String(++taskSeq).padStart(4, "0"), status: "assigned", assigned_by: currentUser ? currentUser.username : "demo-admin", title_key: "task." + body.type, ...body };
      tasks.unshift(t);
      logAudit(currentUser ? currentUser.username : "demo-admin", "task_created", t.id, `${t.type} at ${t.manhole_id} for ${t.worker_id}`);
      return t;
    }
    if ((mm = p.match(/^\/tasks\/([^/]+)\/(accept|done)$/)) && method === "POST") {
      const t = tasks.find((x) => x.id === mm[1]) || notFound();
      t.status = mm[2] === "accept" ? "accepted" : "done";
      if (t.status === "done") t.done_at = iso(now);
      logAudit("demo-admin", "task_" + t.status, t.id, "");
      return t;
    }
    if (method === "GET" && p === "/checkins") return checkins;
    if (method === "GET" && p === "/emergencies") return emergencies;
    if (method === "POST" && p === "/emergency") {
      const e = { id: "EM-" + String(emergencies.length + 1).padStart(4, "0"), status: "open", ...body, ts: body.ts || iso(now), simulated: true };
      emergencies.unshift(e);
      logAudit(e.worker_id, "emergency", e.manhole_id || "-", "SOS from app (simulated)");
      return e;
    }
    if ((mm = p.match(/^\/emergencies\/([^/]+)\/resolve$/)) && method === "POST") {
      const e = emergencies.find((x) => x.id === mm[1]) || notFound();
      e.status = "resolved"; e.resolved_at = iso(now);
      logAudit(currentUser ? currentUser.username : "demo-admin", "emergency_resolved", e.id, "");
      return e;
    }
    if (method === "GET" && p === "/sim/status") return { enabled: true, scenario: scenario.name, started_at: scenario.started_at, nodes: MANHOLES.map((m) => m.id) };
    if (method === "GET" && p === "/config/limits") return { ...L, note: "Fixed by the team. Raw ADC trends, not ppm. Never learned automatically." };
    if (method === "POST" && p === "/sim/scenario") return startScenario(body.scenario || body.name || "normal");
    if (method === "POST" && p === "/audit") { logAudit(currentUser ? currentUser.username : "dashboard", body.action, body.target || "-", body.detail || {}); return { ok: true }; }
    notFound();
  }

  return { handle };
}

