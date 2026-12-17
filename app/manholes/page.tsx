"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePoll } from "@/components/AppContext";
import { Chip, N, SimTag, ago, Loading, Empty, PageHead, mhHref } from "@/components/ui";
import Icon from "@/components/Icon";

export default function Manholes() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [st, setSt] = useState("");
  const { data, error } = usePoll((api) => api.get("/manholes"));
  const rows = (data || []).filter((m: any) =>
    (!st || m.status === st) &&
    (!q || [m.id, m.name, m.area, m.device_id].join(" ").toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHead title="Manholes" sub="Latest reading from each manhole. Gas values are raw sensor counts (0-4095), not ppm. Click a row to open its profile." />
      <div className="card">
        <div className="row no-print" style={{ marginBottom: 16 }}>
          <div className="search"><Icon name="search" size={16} /><input placeholder="Search manhole ID, device ID or area" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search manholes" /></div>
          <select value={st} onChange={(e) => setSt(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option><option value="danger">Danger</option><option value="warning">Warning</option>
            <option value="no_alert">No active alert</option><option value="offline">Offline</option>
          </select>
          <span className="spacer" />
          {data && <span className="small muted">{rows.length} of {data.length} manholes</span>}
        </div>
        {!data ? <Loading error={error} /> : rows.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Manhole</th><th>Status</th><th>Water level</th><th className="num-cell">MQ-136 raw</th><th className="num-cell">MQ-7 raw</th><th className="num-cell">MQ-4 raw</th><th className="num-cell">SHI</th><th className="hide-md">Device</th><th>Last seen</th></tr></thead>
              <tbody>{rows.map((m: any) => {
                const wl = m.latest?.water_level_cm;
                const pct = wl != null && m.depth_cm ? Math.round((wl / m.depth_cm) * 100) : null;
                return (
                  <tr key={m.id} className="clickable" onClick={() => router.push(mhHref(m.id))}>
                    <td><b className="mono">{m.id}</b> <SimTag x={m} /><br /><span className="small muted">{m.name}</span></td>
                    <td><Chip s={m.status} />{m.open_alerts > 0 && <div className="small muted" style={{ marginTop: 4 }}>{m.open_alerts} open alert(s)</div>}</td>
                    <td style={{ minWidth: 140 }}>
                      {wl == null ? <span className="muted">no reading</span> : <>
                        <div className="small"><b>{Number(wl).toFixed(1)} cm</b> <span className="muted">({pct}% of depth)</span></div>
                        <div className="bar" style={{ marginTop: 4 }}><span style={{ width: `${Math.min(100, pct ?? 0)}%`, background: (pct ?? 0) >= 80 ? "var(--danger)" : (pct ?? 0) >= 60 ? "var(--warning)" : "var(--teal-700)" }} /></div>
                      </>}
                    </td>
                    <td className="num-cell"><N v={m.latest?.gas_raw?.mq136} /></td><td className="num-cell"><N v={m.latest?.gas_raw?.mq7} /></td><td className="num-cell"><N v={m.latest?.gas_raw?.mq4} /></td>
                    <td className="num-cell">{m.shi_score == null ? <span className="muted small">insufficient data</span> : <b>{m.shi_score}</b>}</td>
                    <td className="hide-md">{m.device_id}</td><td className="small">{ago(m.last_seen)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        ) : <Empty text="No manholes match this search." />}
      </div>
    </>
  );
}
