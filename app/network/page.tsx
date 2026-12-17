"use client";
import { usePoll } from "@/components/AppContext";
import { fmtHM, fmtT, Legend, Loading, SERIES } from "@/components/ui";
import LineChart from "@/components/LineChart";
import { isoAt } from "@/lib/helpers";

const METRIC: Record<string, string> = { water_level: "water level", mq136_raw: "MQ-136 raw", mq4_raw: "MQ-4 raw", mq7_raw: "MQ-7 raw" };

export default function Network() {
  const { data, error } = usePoll(async (api) => {
    const [fc, mh] = await Promise.all([api.get("/network/first-change"), api.get("/manholes")]);
    const tos = new Set(fc.links.map((l: any) => l.to));
    const ids: string[] = [...new Set<string>([...fc.links.flatMap((l: any) => [l.from, l.to]), ...fc.order.map((o: any) => o.manhole_id)])];
    let start = ids.find((i) => !tos.has(i)); const chain: string[] = [];
    while (start && !chain.includes(start)) { chain.push(start); start = (fc.links.find((l: any) => l.from === start) || {}).to; }
    ids.forEach((i) => { if (!chain.includes(i)) chain.push(i); });
    let sets: any[] = [], from = 0, to = 0;
    if (fc.event_window) {
      from = Date.parse(fc.event_window.from) - 20 * 60e3; to = Math.min(Date.now(), Date.parse(fc.event_window.to) + 40 * 60e3);
      sets = await Promise.all(chain.map((id) => api.get(`/manholes/${encodeURIComponent(id)}/readings?from=${isoAt(from)}&to=${isoAt(to)}`)));
    }
    // colour follows the manhole (its position in /manholes), never its rank
    const color = Object.fromEntries(mh.map((m: any, i: number) => [m.id, SERIES[i % SERIES.length]]));
    return { fc, chain, sets, from, to, color };
  });
  return (
    <>
      <h1>Which manhole changed first?</h1>
      <p className="sub">When several manholes react to one event, the first one to change shows where the problem may start. This is a hint for inspection, not proof of the cause.</p>
      {!data ? <Loading error={error} /> : <Body {...data} />}
    </>
  );
}

function Body({ fc, chain, sets, from, to, color }: any) {
  const ordered = fc.order.filter((o: any) => o.first_change_at);
  const rank: Record<string, number> = Object.fromEntries(ordered.map((o: any, i: number) => [o.manhole_id, i + 1]));
  const info: Record<string, any> = Object.fromEntries(fc.order.map((o: any) => [o.manhole_id, o]));
  const sig = (o: any) => `${METRIC[o.metric] || o.metric} ${o.delta > 0 ? "+" : ""}${o.delta} ${o.unit}`;
  const ds = chain.map((id: string, i: number) => ({ label: id, data: (sets[i]?.readings || []).map((r: any) => ({ x: Date.parse(r.ts), y: r.water_level_cm })), borderColor: color[id] || "#888" }));
  const markers = fc.first && info[fc.first]?.first_change_at ? [{ t: Date.parse(info[fc.first].first_change_at), label: "first change: " + fc.first }] : [];
  return (
    <>
      <div className="card"><h2>Sewer line (flow →)</h2>
        <div className="flow">
          {chain.map((id: string, i: number) => (
            <span key={id} style={{ display: "contents" }}>
              {i > 0 && <span className="arrow">→</span>}
              <div className={`node ${id === fc.first ? "first" : ""}`}>
                <b>{id}</b>{id === fc.first && <> <span className="status danger">changed first</span></>}
                <div className="small">{rank[id] ? `#${rank[id]} · ${fmtHM(Date.parse(info[id].first_change_at))}` : <span className="muted">no change</span>}</div>
                {rank[id] && <div className="small muted">{sig(info[id])}</div>}
              </div>
            </span>
          ))}
        </div>
        <p className="small muted">{fc.event_window ? `Event window: ${fmtT(fc.event_window.from)} to ${fmtT(fc.event_window.to)}. ${fc.note || ""}` : "No event found."}</p>
      </div>
      <div className="grid g2" style={{ marginTop: 24, gridTemplateColumns: "2fr 1fr" }}>
        <div className="card"><h2>Water level during the event</h2>
          <Legend items={chain.map((id: string) => [id, color[id] || "#888"])} />
          {fc.event_window ? <LineChart datasets={ds} yTitle="water level (cm)" yMin={0} xMin={from} xMax={to} markers={markers} height={280} /> : <p className="muted">No event to show.</p>}
        </div>
        <div className="card"><h2>Order of first change</h2>
          <div className="table-wrap"><table><thead><tr><th>#</th><th>Manhole</th><th>First change</th><th>Signal</th></tr></thead>
            <tbody>{fc.order.map((o: any) => <tr key={o.manhole_id}><td>{rank[o.manhole_id] || "-"}</td><td>{o.manhole_id}</td>
              <td className="small">{o.first_change_at ? fmtT(o.first_change_at) : "no change"}</td><td className="small">{o.first_change_at ? sig(o) : ""}</td></tr>)}</tbody></table></div>
        </div>
      </div>
    </>
  );
}
