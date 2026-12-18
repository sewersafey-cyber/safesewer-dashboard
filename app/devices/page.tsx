"use client";
import Link from "next/link";
import Icon from "@/components/Icon";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, Loading, SimTag, ago, mhHref } from "@/components/ui";
import { Battery, Signal } from "@/components/Meters";

const SENSOR_NAME: Record<string, string> = { mq136: "H₂S (MQ-136)", mq7: "CO (MQ-7)", mq4: "CH₄ (MQ-4)", ultrasonic: "Water level", aht20: "Temp / humidity", gps: "GPS" };
const sensorOk = (v: string) => v === "ok" || v === "fix";

export default function Devices() {
  const { limits } = useApp();
  const { data, error } = usePoll((api) => api.get("/devices"));
  const list = data || [];
  const issues = (d: any) => {
    const out: string[] = [];
    if (!d.online) out.push("Offline: no readings, so no warnings for this manhole");
    if (d.battery_v != null && d.battery_v < limits.low_battery_v) out.push("Battery low: replace or charge soon");
    if (d.rssi_dbm != null && d.rssi_dbm <= -80) out.push("Weak signal: readings may drop");
    Object.entries(d.sensors || {}).forEach(([k, v]: any) => { if (!sensorOk(v)) out.push(`${SENSOR_NAME[k] || k}: ${v}`); });
    return out;
  };
  const nOnline = list.filter((d: any) => d.online).length;
  const nIssue = list.filter((d: any) => issues(d).length).length;

  return (
    <>
      <div className="dev-sum">
        <div><Icon name="device" size={18} /><b>{nOnline}</b> of {list.length} online</div>
        <div className={nIssue ? "warn" : ""}><Icon name={nIssue ? "warning" : "check"} size={18} /><b>{nIssue}</b> need attention</div>
        <span className="small muted">A device with no readings gives no warnings for its manhole. Fix offline devices first.</span>
      </div>
      {!data ? <Loading error={error} /> : (
        <div className="dev-grid">
          {list.slice().sort((a: any, b: any) => issues(b).length - issues(a).length).map((d: any) => {
            const iss = issues(d);
            return (
              <div key={d.id} className={"card dev-card" + (!d.online ? " off" : iss.length ? " attn-c" : "")}>
                <div className="row" style={{ flexWrap: "nowrap" }}>
                  <div style={{ minWidth: 0 }}><div className="nowrap"><b className="mono">{d.id}</b> <SimTag x={d} /></div><div className="small muted">in <Link href={mhHref(d.manhole_id)}>{d.manhole_id}</Link> · v{d.fw}</div></div>
                  <span className="spacer" />
                  {d.online ? <Chip s="no_alert" label="Online" /> : <Chip s="offline" />}
                </div>
                <div className="dev-stats">
                  <div><span className="lbl">Battery</span><Battery v={d.battery_v} low={limits.low_battery_v} /></div>
                  <div><span className="lbl">Signal</span><Signal dbm={d.rssi_dbm} /></div>
                  <div><span className="lbl">Last reading</span><b>{ago(d.last_seen)}</b></div>
                  <div><span className="lbl">Missed readings</span><b>{d.missed_readings ?? "–"}</b></div>
                </div>
                <div className="dev-sensors">{d.sensors ? Object.entries(d.sensors).map(([k, v]: any) => (
                  <span key={k} className={"sens " + (sensorOk(v) ? "ok" : "bad")} title={`${SENSOR_NAME[k] || k}: ${v}`}>
                    <Icon name={sensorOk(v) ? "check" : "warning"} size={12} />{SENSOR_NAME[k] || k}</span>))
                  : <span className="small muted">Sensors not reported</span>}</div>
                <div className={"dev-issue" + (iss.length ? " has" : "")}>
                  {iss.length ? iss.map((x) => <div key={x}><Icon name="warning" size={13} />{x}</div>) : <div><Icon name="check" size={13} />All checks passing</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
