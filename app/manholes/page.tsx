"use client";
import { useRouter } from "next/navigation";
import { usePoll } from "@/components/AppContext";
import { Chip, N, SimTag, ago, Loading, mhHref } from "@/components/ui";

export default function Manholes() {
  const router = useRouter();
  const { data, error } = usePoll((api) => api.get("/manholes"));
  return (
    <>
      <h1>Manholes</h1>
      <p className="sub">Latest reading from each manhole. Gas values are raw sensor counts (0-4095), not ppm.</p>
      <div className="card">
        {!data ? <Loading error={error} /> : (
          <table>
            <thead><tr><th>Manhole</th><th>Status</th><th className="num-cell">Water level (cm)</th><th className="num-cell">MQ-136 raw</th><th className="num-cell">MQ-7 raw</th><th className="num-cell">MQ-4 raw</th><th className="num-cell">SHI</th><th>Device</th><th>Last seen</th></tr></thead>
            <tbody>{data.map((m: any) => (
              <tr key={m.id} className="clickable" onClick={() => router.push(mhHref(m.id))}>
                <td><b>{m.id}</b> <SimTag x={m} /><br /><span className="small muted">{m.name}</span></td>
                <td><Chip s={m.status} />{m.open_alerts > 0 && <div className="small muted">{m.open_alerts} open alert(s)</div>}</td>
                <td className="num-cell"><N v={m.latest?.water_level_cm} d={1} /></td>
                <td className="num-cell"><N v={m.latest?.gas_raw?.mq136} /></td><td className="num-cell"><N v={m.latest?.gas_raw?.mq7} /></td><td className="num-cell"><N v={m.latest?.gas_raw?.mq4} /></td>
                <td className="num-cell">{m.shi_score == null ? <span className="muted">insufficient data</span> : m.shi_score}</td>
                <td>{m.device_id}</td><td className="small">{ago(m.last_seen)}</td>
              </tr>))}</tbody>
          </table>
        )}
      </div>
    </>
  );
}
