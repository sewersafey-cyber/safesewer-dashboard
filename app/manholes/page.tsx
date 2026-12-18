"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, SimTag, ago, Loading, Empty, mhHref } from "@/components/ui";
import { GasMeter, WaterMeter, MeterKey } from "@/components/Meters";
import Icon from "@/components/Icon";

const RANK: Record<string, number> = { danger: 0, warning: 1, offline: 2, no_alert: 3 };
const shiWord = (s: number) => (s <= 40 ? ["Poor", "danger"] : s <= 70 ? ["Fair", "warning"] : ["Good", "ok"]);

export default function Manholes() {
  const router = useRouter();
  const { limits } = useApp();
  const [q, setQ] = useState("");
  const [st, setSt] = useState("");
  const { data, error } = usePoll((api) => api.get("/manholes"));
  const all = data || [];
  const count = (s: string) => all.filter((m: any) => m.status === s).length;
  const rows = all
    .filter((m: any) => (!st || m.status === st) && (!q || [m.id, m.name, m.area, m.device_id].join(" ").toLowerCase().includes(q.toLowerCase())))
    .sort((a: any, b: any) => (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9) || a.id.localeCompare(b.id));
  const GL = limits.gas_rise_above_baseline_raw, WL = limits.water_level_fraction_of_depth;
  const FILTERS: [string, string, number][] = [["", "All", all.length], ["danger", "Danger", count("danger")], ["warning", "Warning", count("warning")], ["no_alert", "No alert", count("no_alert")], ["offline", "Offline", count("offline")]];

  return (
    <div className="card">
      <div className="row no-print" style={{ marginBottom: 10 }}>
        <div className="tabs" role="tablist">{FILTERS.map(([v, l, n]) => (
          <button key={l} className={st === v ? "on" : ""} onClick={() => setSt(v)}>{l}<span className="c">{n}</span></button>))}</div>
        <span className="spacer" />
        <div className="search"><Icon name="search" size={16} /><input placeholder="Search ID, device or area" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search manholes" /></div>
      </div>
      <MeterKey />
      {!data ? <Loading error={error} /> : rows.length ? (
        <div className="table-wrap">
          <table className="meters">
            <thead><tr><th>Manhole</th><th>Status</th><th>Water level</th><th>H₂S sensor <span className="th-sub">MQ-136</span></th><th>CO sensor <span className="th-sub">MQ-7</span></th><th>Methane sensor <span className="th-sub">MQ-4</span></th><th>Pipe health</th></tr></thead>
            <tbody>{rows.map((m: any) => {
              const g = m.latest?.gas_raw || {}, b = m.gas_baseline_raw || {};
              const sw = m.shi_score == null ? null : shiWord(m.shi_score);
              return (
                <tr key={m.id} className={"clickable row-" + m.status} onClick={() => router.push(mhHref(m.id))}>
                  <td className="nowrap"><b className="mono">{m.id}</b> <SimTag x={m} /><div className="small muted">{m.name} · {ago(m.last_seen)}</div></td>
                  <td><Chip s={m.status} />{m.open_alerts > 0 && <div className="small muted" style={{ marginTop: 3 }}>{m.open_alerts} {m.status === "no_alert" ? "info notice" : "open alert"}{m.open_alerts > 1 ? "s" : ""}</div>}</td>
                  <td><WaterMeter cm={m.latest?.water_level_cm} depth={m.depth_cm} frac={WL} /></td>
                  <td><GasMeter v={g.mq136} base={b.mq136} lim={GL.mq136} /></td>
                  <td><GasMeter v={g.mq7} base={b.mq7} lim={GL.mq7} /></td>
                  <td><GasMeter v={g.mq4} base={b.mq4} lim={GL.mq4} /></td>
                  <td>{sw ? <span className="shi-pill"><b>{Math.round(m.shi_score)}</b><span className={"meter-word " + sw[1]}>{sw[0]}</span></span> : <span className="small muted">not enough data</span>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      ) : <Empty text="No manholes match this search." />}
    </div>
  );
}
