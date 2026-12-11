// SafeSewer admin dashboard settings.
// Live backend address. Override at build time with NEXT_PUBLIC_API_BASE.
export const DEFAULT_API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "https://safesewer-backend-one8.onrender.com/api/v1";

export const CONFIG = {
  pollMs: 5000,
  // Fallback only. The dashboard reads the real limits from GET /config/limits.
  // Same shape and numbers as the backend. Fixed by the team, never learned.
  // Gas = raw ADC rise above that manhole's own baseline (not ppm).
  limits: {
    gas_rise_above_baseline_raw: {
      mq136: { warning: 300, danger: 700 },
      mq7: { warning: 300, danger: 700 },
      mq4: { warning: 300, danger: 700 },
    },
    water_level_fraction_of_depth: { warning: 0.6, danger: 0.8 },
    stagnant: { min_level_fraction: 0.4, window_min: 20, max_change_cm: 2 },
    low_battery_v: 3.5,
    offline_after_s: 120,
  } as any,
  safetyLine: "Do not enter. Follow your supervisor and use a certified gas detector.",
};
