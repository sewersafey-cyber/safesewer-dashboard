"use client";
import { usePoll } from "@/components/AppContext";
import { Chip, Loading, MhLink, SimTag } from "@/components/ui";
import { DrpView, ShiView } from "@/components/Scores";

export default function Health() {
  const { data, error } = usePoll(async (api) => {
    const mh = await api.get("/manholes");
    const sc = await Promise.all(mh.map((m: any) => api.get(`/manholes/${encodeURIComponent(m.id)}/scores`)));
    return { mh, sc };
  });
  return (
    <>
      <h1>Drainage Recovery (DRP) &amp; Sewer Health Index (SHI)</h1>
      <div className="note">Scores come from the DRP/SHI module through <code>/manholes/{"{id}"}/scores</code>. They are calculated from SIMULATED data using the formulas in the SafeSewer design notes. They are illustrative, not validated. SHI describes the pipe&apos;s operating condition. It is separate from worker safety.</div>
      <div className="card" style={{ marginBottom: 14 }}><p style={{ margin: 0 }}><b>DRP</b> = 100 × clamp((R − 1) / (R<sub>critical</sub> − 1), 0, 1), where R = this recovery time ÷ the manhole&apos;s usual recovery time. &nbsp; <b>SHI</b> = 100 − (0.35·W + 0.30·D + 0.20·O + 0.15·Q).</p></div>
      {!data ? <Loading error={error} /> : (
        <div className="grid g2">
          {data.mh.map((m: any, i: number) => (
            <div key={m.id} className="card">
              <div className="row"><h2 style={{ margin: 0 }}><MhLink id={m.id} /> <SimTag x={m} /></h2><span className="spacer" /><Chip s={m.status} /></div>
              <div className="grid g2" style={{ marginTop: 8 }}>
                <div><div className="small strong">DRP</div><DrpView d={data.sc[i].drp} /></div>
                <div><div className="small strong">SHI</div><ShiView s={data.sc[i].shi} /></div>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
