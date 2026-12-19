import type { Api } from "./api";

export async function allSuggestions(api: Api, list: any[]) {
  const res = await Promise.all(list.map((m) => api.get(`/suggestions?manhole_id=${encodeURIComponent(m.id)}`).catch(() => ({ suggestions: [] }))));
  return res.flatMap((r: any, i: number) => (r.suggestions || []).filter((s: any) => s.key !== "suggest.none").map((s: any) => ({ ...s, manhole_id: list[i].id })));
}
export const waterLim = (limits: any, depth: number) => ({
  warning: Math.round(limits.water_level_fraction_of_depth.warning * depth),
  danger: Math.round(limits.water_level_fraction_of_depth.danger * depth),
});
export const isoAt = (ms: number) => new Date(ms).toISOString();
export const HOUR = 3600e3;

export async function exportCsv(api: Api, id: string, from: number, to: number) {
  const rd = await api.get(`/manholes/${encodeURIComponent(id)}/readings?from=${isoAt(from)}&to=${isoAt(to)}`);
  const cols = ["ts", "manhole_id", "device_id", "simulated", "water_level_cm", "water_distance_cm", "mq136_raw", "mq7_raw", "mq4_raw", "gas_warm", "temp_c", "rh_pct", "battery_v", "rssi_dbm", "seq"];
  const cell = (v: any) => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [
    "# SafeSewer export. Gas values are raw ADC counts (0-4095), NOT ppm." + (rd.simulated ? " SIMULATED DATA." : ""),
    cols.join(","),
    ...rd.readings.map((r: any) => [r.ts, id, r.device_id, r.simulated, r.water_level_cm, r.water_distance_cm, r.gas_raw?.mq136, r.gas_raw?.mq7, r.gas_raw?.mq4, r.gas_warm, r.temp_c, r.rh_pct, r.battery_v, r.rssi_dbm, r.seq].map(cell).join(",")),
  ];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
  a.download = `safesewer_${id}_${isoAt(from).slice(0, 16).replace(/[:T]/g, "-")}.csv`;
  a.click();
  api.post("/audit", { action: "export_csv", target: id, detail: { rows: rd.readings.length } }).catch(() => {});
  return rd.readings.length;
}

// Manholes whose node has reported a GPS fix (or an admin set a location). No made-up coordinates.
export const located = (list: any[]) => (list || []).filter((m) => m.lat != null && m.lon != null);
