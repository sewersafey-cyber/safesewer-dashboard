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
      {/* ---------- why it matters ---------- */}
      <div className="mh-hero">
        <div className="mh-hero-main">
          <div className="mh-kicker"><Icon name="flame" size={14} />Methane intelligence</div>
          <h2 className="mh-title">Find where sewers leak methane, so it can be measured, reduced and one day verified.</h2>
          <p className="mh-sub">Sewer methane is still poorly understood: only a handful of city studies have measured it directly at manhole covers. Continuous, low-cost screening across a whole network could show where to focus.</p>
          <div className="mh-why">
            <div><b>~28×</b><span>stronger than CO₂ at warming the planet, over 100 years<sup>1</sup></span></div>
            <div><b>5–15%</b><span>methane in air is the flammable range: a fire and explosion risk for workers</span></div>
            <div><b>Energy</b><span>methane is the main fuel in biogas; captured gas can be used instead of released</span></div>
          </div>
        </div>
        <div className="mh-study">
          <div className="mh-kicker"><Icon name="report" size={14} />Published evidence</div>
          <div className="mh-study-t">Methane emissions from sewer covers: Calgary, Canada</div>
          <div className="small muted">Univ. of Calgary · J. Air &amp; Waste Management Assoc. (2026)</div>
          <div className="mh-stats">
            <div><b>118</b><span>sewer covers measured directly</span></div>
            <div><b>3.92 t</b><span>CH₄ per year, whole network (estimate)</span></div>
            <div><b>0–0.241</b><span>g CH₄ per hour, per cover</span></div>
            <div><b>1.4%</b><span>of the city&apos;s wastewater-treatment methane</span></div>
          </div>
          <div className="mh-insight"><Icon name="info" size={14} /><span><b>Key finding:</b> covers near spots that favour methane production emitted more often and at higher rates. Emissions are <b>concentrated</b>, which is why finding hotspots matters. Calgary&apos;s total was small; the authors note other cities may differ.</span></div>
          <a className="small" href="https://doi.org/10.1080/10962247.2026.2624095" target="_blank" rel="noreferrer">Read the paper (DOI 10.1080/10962247.2026.2624095) →</a>
        </div>
      </div>

      {/* ---------- pathway ---------- */}
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="card-head"><h2>From sensor to verified reduction</h2><span className="small muted">The Calgary team measured once by hand. SafeSewer aims to watch continuously and point to where measuring is worth it.</span></div>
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
        <div className="small muted"><sup>1</sup> IPCC Sixth Assessment Report: methane&apos;s 100-year global warming potential is about 27–30 times CO₂.</div>
      </div>
    </>
  );
}
