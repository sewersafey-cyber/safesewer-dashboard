"use client";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, Loading, MhLink, N, SimTag, fmtT, ago } from "@/components/ui";
import Icon from "@/components/Icon";

// Stage of each step in the methane pathway. Keep these honest: only "built" is working today.
type Stage = "built" | "proto" | "future";
const STAGE: Record<Stage, [string, string]> = {
  built: ["Working in prototype", "ok"],
  proto: ["Needs calibrated sensor", "warning"],
  future: ["Future", "offline"],
};
const PATH: [string, string, string, Stage][] = [
  ["gas", "Detect", "MQ-4 sensor in each manhole flags methane-like rises against that manhole's own baseline.", "built"],
  ["flame", "Rank hotspots", "Manholes are ranked by how often and how strongly they rise, so crews know where to look first.", "built"],
  ["search", "Verify", "Send a calibrated methane instrument to the top-ranked manholes to measure real emission rates.", "proto"],
  ["tasks", "Reduce", "Fix the cause: desilting, ventilation, sealing, or methane capture where volumes justify it.", "future"],
  ["compare", "Re-measure", "Compare before and after with the same calibrated method to show the reduction.", "future"],
  ["report", "Carbon project", "Only with calibrated data, an approved methodology and third-party verification.", "future"],
];

export default function Methane() {
  const { limits } = useApp();
  const { data, error } = usePoll(async (api) => ({ hs: await api.get("/methane/hotspots"), me: await api.get("/methane/events") }));
  const rk = data?.hs?.ranking || [];
  const ev = (data?.me?.events || []).slice().reverse();
  const max = Math.max(...rk.map((h: any) => Math.max(0, h.mean_rise_raw || 0)), 1);
  const ongoing = ev.filter((e: any) => !e.ended_at).length;
  const top = rk[0];

  return (
    <>
      {/* ---------- pathway ---------- */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="card-head"><h2>From sensor to verified reduction</h2><span className="small muted">How SafeSewer&apos;s methane data could support a carbon-reduction project, step by step.</span></div>
        <div className="mh-path">
          {PATH.map(([ic, t, d, st], i) => (
            <div key={t} className={"mh-step " + st}>
              <div className="mh-step-n">{i + 1}</div>
              <div className="mh-step-h"><Icon name={ic} size={16} /><b>{t}</b></div>
              <div className="mh-step-d">{d}</div>
              <span className={"mh-tag " + STAGE[st][1]}>{STAGE[st][0]}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ---------- live data ---------- */}
      {!data ? <Loading error={error} /> : (
        <div className="grid g2" style={{ gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)" }}>
          <div className="card">
            <div className="card-head"><h2>Hotspot ranking</h2><span className="small muted">last {data.hs.hours || 24} h · indicative, raw sensor values</span></div>
            {top && <div className="mh-top"><Icon name="flame" size={16} /><span>Top hotspot now: <MhLink id={top.manhole_id} /> with {top.events} event{top.events === 1 ? "" : "s"}. A good first place to send a calibrated meter.</span></div>}
            {rk.length ? (
              <div className="mh-rank">{rk.map((h: any) => (
                <div key={h.manhole_id} className="mh-rank-row">
                  <span className="mh-rank-n">{h.rank}</span>
                  <span className="mh-rank-id"><MhLink id={h.manhole_id} /> <SimTag x={h} /></span>
                  <span className="mh-rank-bar"><span style={{ width: `${(Math.max(0, h.mean_rise_raw) / max) * 100}%` }} /></span>
                  <span className="small muted mh-rank-v">{h.mean_rise_raw > 0 ? <>avg rise <b><N v={h.mean_rise_raw} d={0} /></b> · </> : "no rise · "}peak <N v={h.max_rise_raw} /> · {h.events} event{h.events === 1 ? "" : "s"}</span>
                </div>))}</div>
            ) : <p className="muted">Not enough data yet.</p>}
          </div>
          <div className="card">
            <div className="card-head"><h2>Methane events</h2>{ongoing > 0 && <Chip s="warning" label={`${ongoing} ongoing`} />}<span className="spacer" /><span className="small muted">rise ≥ {limits.gas_rise_above_baseline_raw.mq4.warning} raw</span></div>
            {ev.length ? <div className="panel-body" style={{ maxHeight: 220 }}>
              {ev.slice(0, 12).map((e: any) => (
                <div key={e.id} className="attn">
                  <Icon name="flame" size={16} />
                  <div className="what"><div className="small strong">{e.manhole_id} · peak <N v={e.peak_mq4_raw} /> (baseline <N v={e.baseline_mq4_raw} />)</div>
                    <div className="sub2">{fmtT(e.started_at)} · {e.ended_at ? `${Math.round((Date.parse(e.ended_at) - Date.parse(e.started_at)) / 60000)} min` : `ongoing, started ${ago(e.started_at)}`}</div></div>
                </div>))}
            </div> : <div className="empty"><Icon name="check" size={22} /><div>No methane events recorded.</div></div>}
          </div>
        </div>
      )}

      {/* ---------- honest limits ---------- */}
      <div className="mh-claims">
        <div><b className="ok-t"><Icon name="check" size={14} />What this data can do today</b>Show which manholes rise most often, and where to send a calibrated instrument first.</div>
        <div><b className="no-t"><Icon name="danger" size={14} />What it cannot do yet</b>Measure methane concentration or emissions. MQ-4 values are raw sensor counts, not ppm. No carbon credits are claimed or earned from this data.</div>
      </div>
    </>
  );
}
