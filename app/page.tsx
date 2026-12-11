"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePoll } from "@/components/AppContext";
import { Chip, PrioChip, alertText, ago, Loading, mhHref } from "@/components/ui";
import { allSuggestions } from "@/lib/helpers";
import { useRouter } from "next/navigation";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div id="map" /> });

export default function Overview() {
  const router = useRouter();
  const { data, error } = usePoll(async (api) => {
    const [list, alerts, devs, tasks] = await Promise.all([api.get("/manholes"), api.get("/alerts?status=open"), api.get("/devices"), api.get("/tasks")]);
    return { list, alerts, devs, tasks, sugg: await allSuggestions(api, list) };
  });
  if (!data) return <><h1>Overview</h1><Loading error={error} /></>;
  const { list, alerts, devs, tasks, sugg } = data;
  const danger = alerts.filter((a: any) => a.level === "danger").length;
  const tiles: [any, string][] = [
    [list.length, "Manholes monitored"], [`${devs.filter((d: any) => d.online).length} / ${devs.length}`, "Devices online"],
    [alerts.length, `Open alerts (${danger} danger)`], [tasks.filter((t: any) => t.status !== "done").length, "Open tasks"],
  ];
  return (
    <>
      <h1>Overview</h1>
      <p className="sub">All monitored manholes in one place. Colours show alert state, not safety.</p>
      <div className="grid g4">{tiles.map(([v, l]) => <div key={l} className="card tile"><div className="num">{v}</div><div className="lbl">{l}</div></div>)}</div>
      <div className="grid g2" style={{ marginTop: 14, gridTemplateColumns: "3fr 2fr" }}>
        <div className="card">
          <div className="row"><h2>Live map</h2><span className="spacer" /><span className="small muted">Lines = sewer flow direction</span></div>
          <MapView manholes={list} />
          <div className="legend" style={{ marginTop: 8 }}>{["no_alert", "warning", "danger", "offline"].map((s) => <span key={s}><Chip s={s} /></span>)}</div>
        </div>
        <div className="card">
          <h2>Open alerts</h2>
          {alerts.length ? (
            <>
              <table><tbody>{alerts.slice(0, 8).map((a: any) => (
                <tr key={a.id} className="clickable" onClick={() => router.push(mhHref(a.manhole_id))}>
                  <td><Chip s={a.level} /></td><td><b>{a.manhole_id}</b><br />{alertText(a)}</td><td className="small muted">{ago(a.created_at)}</td>
                </tr>))}</tbody></table>
              {alerts.length > 8 && <Link href="/alerts/">All {alerts.length} open alerts →</Link>}
            </>
          ) : <p className="muted">No open alerts. This does not mean any manhole is safe to enter.</p>}
          <h2 style={{ marginTop: 16 }}>Suggested actions <span className="small muted">(rule based)</span></h2>
          {sugg.length ? sugg.slice(0, 5).map((s: any, i: number) => <div key={i} style={{ marginBottom: 8 }}><PrioChip p={s.priority} /> <b>{s.manhole_id}</b> {s.text}</div>) : <p className="muted">No suggestions right now.</p>}
        </div>
      </div>
    </>
  );
}
