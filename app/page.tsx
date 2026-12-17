"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, PrioChip, SimTag, alertText, ago, fmtT, Loading, Empty, mhHref, STATUS_COLOR, TASK_TYPES } from "@/components/ui";
import Icon from "@/components/Icon";
import { allSuggestions } from "@/lib/helpers";

const MapView = dynamic(() => import("@/components/MapView"), { ssr: false, loading: () => <div id="map" className="skeleton" /> });

const RANK: Record<string, number> = { danger: 0, warning: 1, offline: 2, no_alert: 3 };
const STRIP: [string, string, string][] = [
  ["danger", "Danger", "danger"], ["warning", "Warning", "warning"], ["no_alert", "No active alert", "check"], ["offline", "Offline / no data", "offline"],
];
const TASK_STATE: Record<string, string> = { assigned: "Assigned", accepted: "Accepted", done: "Finished" };

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export default function Overview() {
  const { user } = useApp();
  const { data, error } = usePoll(async (api) => {
    const [list, alerts, devs, tasks, em] = await Promise.all([
      api.get("/manholes"), api.get("/alerts?status=open"), api.get("/devices"), api.get("/tasks"), api.get("/emergencies").catch(() => []),
    ]);
    return { list, alerts, devs, tasks, em, sugg: await allSuggestions(api, list) };
  });
  const head = (
    <div className="page-head">
      <div>
        <div className="greet">{greeting()}, {user?.name} · Shivajinagar, Pune · {new Date().toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })}</div>
        <h1>Network overview</h1>
        <p className="sub">Live state of every monitored manhole. Colours show the alert state, never permission to enter.</p>
      </div>
      <Link href="/manholes/" className="btn ghost">All manholes <Icon name="arrow" size={16} /></Link>
    </div>
  );
  if (!data) return <>{head}<Loading error={error} /></>;
  const { list, alerts, devs, tasks, em, sugg } = data;

  const count = (s: string) => list.filter((m: any) => m.status === s).length;
  const attention = list.filter((m: any) => m.status !== "no_alert" || m.open_alerts > 0).sort((a: any, b: any) => (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9));
  const alertFor = (id: string) => alerts.filter((a: any) => a.manhole_id === id).sort((a: any, b: any) => (a.level === "danger" ? -1 : 1) - (b.level === "danger" ? -1 : 1))[0];
  const dangerAlerts = alerts.filter((a: any) => a.level === "danger").length;
  const online = devs.filter((d: any) => d.online).length;
  const openTasks = tasks.filter((t: any) => t.status !== "done");
  const openSos = (em || []).filter((e: any) => e.status === "open").length;

  const tiles: { lbl: string; num: any; hint: string; href: string; icon: string; danger?: boolean }[] = [
    { lbl: "Open alerts", num: alerts.length, hint: `${dangerAlerts} danger · ${alerts.length - dangerAlerts} warning/other`, href: "/alerts/", icon: "bell", danger: dangerAlerts > 0 },
    { lbl: "Devices online", num: `${online} / ${devs.length}`, hint: devs.length - online ? `${devs.length - online} offline: no warnings from those` : "All devices reporting", href: "/devices/", icon: "device" },
    { lbl: "Open tasks", num: openTasks.length, hint: `${openTasks.filter((t: any) => t.status === "assigned").length} waiting for a cleaner to accept`, href: "/tasks/", icon: "tasks" },
    { lbl: "Active SOS", num: openSos, hint: openSos ? "Call the worker now" : "No emergency calls", href: "/tasks/#sos", icon: "sos", danger: openSos > 0 },
  ];

  return (
    <>
      {head}

      <div className="card status-strip" style={{ marginBottom: 24 }}>
        {STRIP.map(([s, label, icon]) => (
          <div key={s}>
            <span className="ic" style={{ background: `var(--${s === "no_alert" ? "ok" : s}-bg)`, color: STATUS_COLOR[s] }}><Icon name={icon} size={22} /></span>
            <div><div className="n">{count(s)}</div><div className="l">{label}</div></div>
          </div>
        ))}
      </div>

      <div className="grid g4" style={{ marginBottom: 24 }}>
        {tiles.map((t) => (
          <Link key={t.lbl} href={t.href} className={"card tile" + (t.danger ? " danger" : "")}>
            <span className="lbl"><Icon name={t.icon} size={16} />{t.lbl}</span>
            <span className="num">{t.num}</span>
            <span className="hint">{t.hint}</span>
          </Link>
        ))}
      </div>

      <div className="grid home-main" style={{ gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)", marginBottom: 24 }}>
        <div className="card">
          <div className="card-head"><h2>Live map</h2><span className="spacer" /><span className="small muted">Dashed lines = sewer flow direction</span></div>
          <MapView manholes={list} />
          <div className="legend" style={{ marginTop: 12, marginBottom: 0 }}>{["danger", "warning", "no_alert", "offline"].map((s) => <Chip key={s} s={s} />)}</div>
        </div>
        <div className="card">
          <div className="card-head"><h2>Needs attention</h2><span className="spacer" /><Link href="/alerts/" className="small">Alert centre →</Link></div>
          {attention.length ? attention.map((m: any) => {
            const a = alertFor(m.id);
            return (
              <Link key={m.id} href={mhHref(m.id)} className="attn">
                {m.status === "no_alert" && a ? <Chip s={a.level} /> : <Chip s={m.status} />}
                <div className="what">
                  <div className="id">{m.id} <SimTag x={m} /></div>
                  <div className="small muted">{a ? alertText(a) : m.status === "offline" ? "No readings: treat as unknown" : m.name} · {ago(a?.created_at || m.last_seen)}</div>
                </div>
                <Icon name="arrow" size={16} className="muted" />
              </Link>
            );
          }) : <Empty text="No manhole has an active alert. This is not permission to enter." />}
          {attention.some((m: any) => m.status === "danger" || m.status === "warning") && <p className="small" style={{ color: "var(--danger-fg)", margin: "12px 0 0", fontWeight: 500 }}>Do not enter. Follow your supervisor and use a certified gas detector.</p>}
        </div>
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-head"><h2>Manholes at a glance</h2><span className="spacer" /><span className="small muted">Water level as % of manhole depth · gas = raw value, not ppm</span></div>
        <div className="mh-cards">
          {[...list].sort((a: any, b: any) => (RANK[a.status] ?? 9) - (RANK[b.status] ?? 9) || a.id.localeCompare(b.id)).map((m: any) => {
            const wl = m.latest?.water_level_cm;
            const pct = wl != null && m.depth_cm ? Math.round((wl / m.depth_cm) * 100) : null;
            const g = m.latest?.gas_raw || {};
            return (
              <Link key={m.id} href={mhHref(m.id)} className={"mh-card " + m.status}>
                <div className="row" style={{ justifyContent: "space-between" }}><span className="id">{m.id}</span><Chip s={m.status} /></div>
                <div className="small muted" style={{ marginTop: -6 }}>{m.name}</div>
                <div>
                  <div className="metric"><span><Icon name="drop" size={12} /> Water</span><b>{pct == null ? "no reading" : `${pct}% · ${Number(wl).toFixed(0)} cm`}</b></div>
                  <div className="bar" style={{ marginTop: 5 }}><span style={{ width: `${Math.min(100, pct ?? 0)}%`, background: pct == null ? "transparent" : pct >= 80 ? "var(--danger)" : pct >= 60 ? "var(--warning)" : "var(--teal-700)" }} /></div>
                </div>
                <div className="metric"><span>Gas raw (136 / 7 / 4)</span><b>{g.mq136 ?? "-"} / {g.mq7 ?? "-"} / {g.mq4 ?? "-"}</b></div>
                <div className="metric"><span>Last reading</span><b>{ago(m.last_seen)}</b></div>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="card-head"><h2>Suggested actions</h2><span className="small muted">rule based, not AI</span></div>
          {sugg.length ? sugg.slice(0, 5).map((s: any, i: number) => (
            <div key={i} className="attn" style={{ cursor: "default" }}>
              <PrioChip p={s.priority} /><div className="what"><span className="id">{s.manhole_id}</span> <span className="small">{s.text}</span></div>
            </div>
          )) : <Empty text="No suggestions right now." />}
        </div>
        <div className="card">
          <div className="card-head"><h2>Open tasks</h2><span className="spacer" /><Link href="/tasks/" className="small">Task board →</Link></div>
          {openTasks.length ? openTasks.slice(0, 5).map((t: any) => (
            <div key={t.id} className="attn" style={{ cursor: "default" }}>
              <Chip s={t.status === "assigned" ? "info" : "acknowledged"} label={TASK_STATE[t.status] || t.status} />
              <div className="what"><div><b>{TASK_TYPES[t.type] || t.type}</b> · {t.manhole_id}</div><div className="small muted">{t.worker_id || "Not assigned"} · due {fmtT(t.due_at)}</div></div>
            </div>
          )) : <Empty text="No open tasks." />}
        </div>
      </div>
    </>
  );
}
