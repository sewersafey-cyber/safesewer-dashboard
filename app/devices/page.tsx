"use client";
import Icon from "@/components/Icon";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, Loading, N, SimTag, ago } from "@/components/ui";

const sig = (r: number | null) => (r == null ? "-" : r > -67 ? "good" : r > -80 ? "fair" : "weak");
export default function Devices() {
  const { limits } = useApp();
  const { data, error } = usePoll((api) => api.get("/devices"));
  return (
    <>
      <p className="hint"><Icon name="info" size={14} />A device with no readings gives no warnings for its manhole. Fix offline devices first.</p>
      <div className="card">
        {!data ? <Loading error={error} /> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Device</th><th>Manhole</th><th>Status</th><th className="num-cell">Battery</th><th>Signal</th><th>Last seen</th><th className="num-cell">Missed readings</th><th>Firmware</th><th>Sensors</th></tr></thead>
            <tbody>{data.map((d: any) => (
              <tr key={d.id}>
                <td style={{ whiteSpace: "nowrap" }}><b>{d.id}</b> <SimTag x={d} /></td><td style={{ whiteSpace: "nowrap" }}>{d.manhole_id}</td>
                <td>{d.online ? <Chip s="no_alert" label="Online" /> : <Chip s="offline" />}</td>
                <td className="num-cell"><N v={d.battery_v} d={2} /> V{d.battery_v < limits.low_battery_v && <div><Chip s="warning" label="Low" /></div>}</td>
                <td><N v={d.rssi_dbm} /> dBm <span className="small muted">({sig(d.rssi_dbm)})</span></td>
                <td className="small">{ago(d.last_seen)}</td><td className="num-cell"><N v={d.missed_readings} /></td><td>{d.fw}</td>
                <td>{d.sensors ? Object.entries(d.sensors).map(([k, v]: any) => (
                  <span key={k} className="small" style={{ marginRight: 8 }}>{k}: <b style={{ color: v === "ok" || v === "fix" ? "var(--ink)" : "var(--danger-fg)" }}>{v}</b></span>))
                  : <span className="small muted">not reported</span>}</td>
              </tr>))}</tbody>
          </table></div>
        )}
      </div>
    </>
  );
}
