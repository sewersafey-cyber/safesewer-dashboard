"use client";
import { useApp, usePoll } from "@/components/AppContext";
import { Loading, MhLink, N, SimTag, SERIES, fmtT } from "@/components/ui";

export default function Methane() {
  const { limits } = useApp();
  const { data, error } = usePoll(async (api) => ({ hs: await api.get("/methane/hotspots"), me: await api.get("/methane/events") }));
  const rk = data?.hs?.ranking || [];
  const ev = data?.me?.events || [];
  const max = Math.max(...rk.map((h: any) => Math.max(0, h.mean_rise_raw || 0)), 1);
  return (
    <>
      <h1>Methane hotspots (indicative)</h1>
      <div className="note">Ranking uses the raw MQ-4 sensor response only. It is <b>not</b> a methane concentration, not ppm and not an emissions figure. Use it to decide where to send a calibrated methane instrument. No carbon credits can be claimed from this data.</div>
      {!data ? <Loading error={error} /> : (
        <div className="grid g2" style={{ gridTemplateColumns: "3fr 2fr" }}>
          <div className="card"><h2>Ranking, last {data.hs.hours || 24} h</h2>
            {rk.length ? <>
              <div className="table-wrap"><table><thead><tr><th>#</th><th>Manhole</th><th>Average rise above baseline (raw)</th><th className="num-cell">Highest rise (raw)</th><th className="num-cell">Events</th><th className="num-cell">Baseline (raw)</th></tr></thead>
                <tbody>{rk.map((h: any) => (
                  <tr key={h.manhole_id}><td>{h.rank}</td><td><MhLink id={h.manhole_id} /> <SimTag x={h} /></td>
                    <td style={{ minWidth: 160 }}><N v={h.mean_rise_raw} d={1} /><div className="bar"><span style={{ width: `${(Math.max(0, h.mean_rise_raw) / max) * 100}%`, background: SERIES[2] }} /></div></td>
                    <td className="num-cell"><N v={h.max_rise_raw} /></td><td className="num-cell"><N v={h.events} /></td><td className="num-cell"><N v={h.baseline_raw} /></td></tr>))}</tbody></table></div>
              <p className="small muted">Ranked by number of events, then average rise. {data.hs.note}</p>
            </> : <p className="muted">Not enough data yet.</p>}
          </div>
          <div className="card"><h2>Methane event log <span className="small muted">(MQ-4 ≥ {limits.gas_rise_above_baseline_raw.mq4.warning} raw above its baseline)</span></h2>
            {ev.length ? <div className="table-wrap"><table><thead><tr><th>Start</th><th>Manhole</th><th className="num-cell">Minutes</th><th className="num-cell">Peak raw</th><th className="num-cell">Baseline raw</th></tr></thead>
              <tbody>{ev.map((e: any) => (
                <tr key={e.id}><td className="small">{fmtT(e.started_at)}</td><td>{e.manhole_id}</td>
                  <td className="num-cell">{e.ended_at ? Math.round((Date.parse(e.ended_at) - Date.parse(e.started_at)) / 60000) : <b>ongoing</b>}</td>
                  <td className="num-cell"><N v={e.peak_mq4_raw} /></td><td className="num-cell"><N v={e.baseline_mq4_raw} /></td></tr>))}</tbody></table></div>
              : <p className="muted">No methane events recorded.</p>}
          </div>
        </div>
      )}
    </>
  );
}
