"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePoll } from "@/components/AppContext";
import { Chip, PrioChip, alertText, ago, fmtT, Loading, Empty, mhHref, STATUS_COLOR, TASK_TYPES } from "@/components/ui";
import Icon from "@/components/Icon";
import { allSuggestions, located } from "@/lib/helpers";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div id="map" className="skeleton" /> });

const RANK: Record<string, number> = { danger: 0, warning: 1, offline: 2, no_alert: 3 };
const TASK_STATE: Record<string, string> = { assigned: "Assigned", accepted: "Accepted", done: "Finished" };
const bg = (s: string) => `var(--${s === "no_alert" ? "ok" : s}-bg)`;

export default function Overview() {
  const [tab, setTab] = useState<"mh" | "act" | "tasks">("mh");
  const { data, error } = usePoll(async (api) => {
    const [list, alerts, tasks, em, visits] = await Promise.all([
      api.get("/manholes"), api.get("/alerts?status=open"), api.get("/tasks"), api.get("/emergencies").catch(() => []),
      api.get("/site-visits?status=open").catch(() => []),
    ]);
    return { list, alerts, tasks, em, visits, sugg: await allSuggestions(api, list) };
  });
  if (!data) return <Loading error={error} />;
  const { list, alerts, tasks, em, visits, sugg } = data;
  const onSite = (visits || []).length;
  const late = (visits || []).filter((v: any) => v.status === "overdue").length;

  const count = (s: string) => list.filter((m: any) => m.status === s).length;
  const sorted = [...list].sort((a: any, b: any) => (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9) || (b.open_alerts || 0) - (a.open_alerts || 0) || a.id.localeCompare(b.id));
  const alertFor = (id: string) => alerts.filter((a: any) => a.manhole_id === id).sort((a: any, b: any) => (a.level === "danger" ? -1 : 1) - (b.level === "danger" ? -1 : 1))[0];
  const openTasks = tasks.filter((t: any) => t.status !== "done");
  const openSos = (em || []).filter((e: any) => e.status === "open").length;
  const needs = list.filter((m: any) => m.status === "danger" || m.status === "warning").length;

  const kpis: { n: any; l: string; icon: string; color: string; bg: string; href: string; alarm?: boolean }[] = [
    { n: count("danger"), l: "Danger", icon: "danger", color: STATUS_COLOR.danger, bg: bg("danger"), href: "/alerts/", alarm: count("danger") > 0 },
    { n: count("warning"), l: "Warning", icon: "warning", color: STATUS_COLOR.warning, bg: bg("warning"), href: "/alerts/" },
    { n: count("no_alert"), l: "No active alert", icon: "check", color: STATUS_COLOR.no_alert, bg: bg("no_alert"), href: "/manholes/" },
    { n: count("offline"), l: "Offline / no data", icon: "offline", color: STATUS_COLOR.offline, bg: bg("offline"), href: "/devices/" },
    { n: onSite, l: late ? `On site · ${late} NOT OUT` : "Cleaners on site", icon: "users", color: late ? STATUS_COLOR.danger : "var(--teal-700)", bg: late ? bg("danger") : "var(--teal-100)", href: "/tasks/#onsite", alarm: late > 0 },
    { n: openSos, l: "Active SOS", icon: "sos", color: STATUS_COLOR.danger, bg: bg("danger"), href: "/tasks/#sos", alarm: openSos > 0 },
  ];

  return (
    <>
      <div className="kpis">
        {kpis.map((k) => (
          <Link key={k.l} href={k.href} className={"kpi" + (k.alarm ? " alarm" : "")}>
            <span className="ic" style={{ background: k.bg, color: k.color }}><Icon name={k.icon} size={18} /></span>
            <div style={{ minWidth: 0 }}><div className="n">{k.n}</div><div className="l">{k.l}</div></div>
          </Link>
        ))}
      </div>

      <div className="overview">
        <div className="card map-card">
          <div className="card-head">
            <h2>Live map</h2><span className="small muted">{located(list).length} of {list.length} manholes have a GPS location · dashed line = flow direction</span>
            <span className="spacer" />
            <div className="row hide-sm">{["danger", "warning", "no_alert", "offline"].map((s) => <Chip key={s} s={s} />)}</div>
          </div>
          <MapView manholes={list} />
        </div>

        <div className="card">
          <div className="tabs" style={{ marginBottom: 8, alignSelf: "flex-start" }} role="tablist">
            <button className={tab === "mh" ? "on" : ""} onClick={() => setTab("mh")}>Manholes<span className="c">{needs || list.length}</span></button>
            <button className={tab === "act" ? "on" : ""} onClick={() => setTab("act")}>Actions<span className="c">{sugg.length}</span></button>
            <button className={tab === "tasks" ? "on" : ""} onClick={() => setTab("tasks")}>Tasks<span className="c">{openTasks.length}</span></button>
          </div>
          <div className="panel-body">
            {tab === "mh" && sorted.map((m: any) => {
              const a = alertFor(m.id);
              const wl = m.latest?.water_level_cm;
              const pct = wl != null && m.depth_cm ? Math.round((wl / m.depth_cm) * 100) : null;
              return (
                <Link key={m.id} href={mhHref(m.id)} className="attn">
                  {m.status === "no_alert" && a ? <Chip s={a.level} /> : <Chip s={m.status} label={m.status === "no_alert" ? "No alert" : undefined} />}
                  <div className="what">
                    <div className="id">{m.id}</div>
                    <div className="sub2">{a ? alertText(a) : m.status === "offline" ? "No readings: treat as unknown" : m.name} · {ago(a?.created_at || m.last_seen)}</div>
                  </div>
                  <div className="mini-bar" title={pct == null ? "No water reading" : `Water ${pct}% of depth`}>
                    <div className="small muted" style={{ textAlign: "right" }}>{pct == null ? "–" : `${pct}%`}</div>
                    <div className="bar"><span style={{ width: `${Math.min(100, pct ?? 0)}%`, background: (pct ?? 0) >= 80 ? "var(--danger)" : (pct ?? 0) >= 60 ? "var(--warning)" : "var(--teal-700)" }} /></div>
                  </div>
                </Link>
              );
            })}
            {tab === "act" && (sugg.length ? sugg.map((s: any, i: number) => (
              <div key={i} className="attn">
                <PrioChip p={s.priority} /><div className="what"><div className="id">{s.manhole_id}</div><div className="small">{s.text}</div></div>
              </div>
            )) : <Empty text="No suggestions right now." />)}
            {tab === "tasks" && (openTasks.length ? openTasks.map((t: any) => (
              <div key={t.id} className="attn">
                <Chip s={t.status === "assigned" ? "info" : "acknowledged"} label={TASK_STATE[t.status] || t.status} />
                <div className="what"><div><b>{TASK_TYPES[t.type] || t.type}</b> · {t.manhole_id}</div><div className="sub2">{t.worker_id || "Not assigned"} · due {fmtT(t.due_at)}</div></div>
              </div>
            )) : <Empty text="No open tasks." />)}
          </div>
          <div className="row" style={{ borderTop: "1px solid var(--line)", margin: "0 -16px -16px", padding: "10px 16px" }}>
            {tab === "mh" && <><span className="small muted">Water = % of manhole depth</span><span className="spacer" /><Link href="/manholes/" className="small">All manholes →</Link></>}
            {tab === "act" && <><span className="small muted">Rule based, not AI</span><span className="spacer" /><Link href="/alerts/" className="small">Alert centre →</Link></>}
            {tab === "tasks" && <><span className="spacer" /><Link href="/tasks/" className="small">Task board →</Link></>}
          </div>
        </div>
      </div>
    </>
  );
}
