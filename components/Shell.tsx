"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isStaff } from "@/lib/auth";
import { useApp, usePoll } from "./AppContext";
import { alertText, fmtHM, fmtT } from "./ui";
import Icon from "./Icon";
import { SignupPopups, VisitPopups, Wa, hm, minsLeft } from "./SiteVisits";

type NavItem = { href: string; label: string; icon: string };
const NAV: [string, NavItem[]][] = [
  ["Monitor", [
    { href: "/", label: "Overview & map", icon: "map" },
    { href: "/manholes/", label: "Manholes", icon: "manhole" },
    { href: "/alerts/", label: "Alerts", icon: "bell" },
  ]],
  ["Operations", [
    { href: "/tasks/", label: "Tasks & workers", icon: "tasks" },
    { href: "/workers/", label: "Cleaners", icon: "users" },
    { href: "/devices/", label: "Device health", icon: "device" },
  ]],
  ["Analytics", [
    { href: "/network/", label: "Which changed first", icon: "branch" },
    { href: "/health/", label: "DRP & SHI", icon: "gauge" },
    { href: "/methane/", label: "Methane hotspots", icon: "flame" },
    { href: "/compare/", label: "Before / after", icon: "compare" },
  ]],
  ["Records", [
    { href: "/reports/", label: "Reports & audit", icon: "report" },
    { href: "/database/", label: "Database (live)", icon: "device" },
  ]],
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const { user } = useApp();
  const path = usePathname() || "/";
  const router = useRouter();
  const onLogin = path.startsWith("/login");
  useEffect(() => { if (!user && !onLogin) router.replace("/login/"); }, [user, onLogin, router]);
  if (onLogin) return <>{children}</>;
  if (!user) return <p className="muted" style={{ padding: 20 }}>Redirecting to login…</p>;
  return <LoggedIn path={path}>{children}</LoggedIn>;
}

function useTheme() {
  const [theme, setTheme] = useState<string>("light");
  useEffect(() => { setTheme(document.documentElement.dataset.theme || "light"); }, []);
  const toggle = () => {
    const t = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = t;
    localStorage.setItem("ss_theme", t);
    setTheme(t);
  };
  return { theme, toggle };
}

function LoggedIn({ children, path }: { children: React.ReactNode; path: string }) {
  const { api, refresh, toast, user, logout } = useApp();
  const staff = isStaff(user);
  const { theme, toggle } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => { setDrawer(false); }, [path]);
  useEffect(() => { setCollapsed(localStorage.getItem("ss_side") === "collapsed"); }, []);
  const toggleSide = () => { const c = !collapsed; setCollapsed(c); localStorage.setItem("ss_side", c ? "collapsed" : "open"); };

  const status = usePoll(async (a) => {
    const [open, em, visits, workers] = await Promise.all([
      a.get("/alerts?status=open"), a.get("/emergencies").catch(() => []), a.get("/site-visits?status=open").catch(() => null),
      a.get("/workers").catch(() => null),
    ]);
    return { open, em: (em || []).filter((e: any) => e.status === "open"), visits: visits as any[] | null, workers: workers as any[] | null, at: Date.now() };
  });
  const s = status.data;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/manholes/" && path.startsWith("/manhole/")));
  const here = NAV.flatMap(([g, items]) => items.map((i) => ({ ...i, group: g }))).find((i) => active(i.href));
  const pageTitle = path.startsWith("/manhole/") ? "Manhole profile" : here?.label || "SafeSewer";
  const crumb = path.startsWith("/manhole/") ? "Monitor / Manholes" : here ? here.group : "";
  const danger = (s?.open || []).filter((a: any) => a.level === "danger");
  const dangerMh = Array.from(new Set(danger.map((a: any) => a.manhole_id)));
  const overdue = (s?.visits || []).filter((v: any) => v.status === "overdue");
  const sos = s?.em[0];
  const sosMap = sos && sos.lat != null && sos.lon != null ? `https://www.openstreetmap.org/?mlat=${sos.lat}&mlon=${sos.lon}#map=18/${sos.lat}/${sos.lon}` : null;

  async function resolve(id: any) { await api.post(`/emergencies/${id}/resolve`, {}); toast("SOS marked handled and logged"); refresh(); }


  return (
    <div className={"app" + (collapsed ? " collapsed" : "") + (drawer ? " drawer" : "")}>
      <div className="scrim" onClick={() => setDrawer(false)} />
      <nav className="side" aria-label="Main menu">
        <div className="logo-row">
          <Link href="/" className="logo"><Icon name="logo" size={24} /><span>SafeSewer</span></Link>
          <button className="side-icon hide-md" onClick={toggleSide} title={collapsed ? "Expand menu" : "Collapse menu"} aria-label="Collapse or expand the menu"><Icon name="menu" size={16} /></button>
        </div>
        {NAV.map(([group, items]) => (
          <div key={group}>
            <div className="group">{group}</div>
            {items.map((i) => (
              <Link key={i.href} href={i.href} className={"nav" + (active(i.href) ? " active" : "")} title={i.label}>
                <Icon name={i.icon} size={18} />
                <span className="label">{i.label}</span>
                {i.href === "/alerts/" && s && s.open.length > 0 && <span className="count">{s.open.length}</span>}
              </Link>
            ))}
          </div>
        ))}
        <div className="bottom">
          <div className="user">
            <div className="avatar">{(user?.name || "?").slice(0, 1).toUpperCase()}</div>
            <div className="who">
              <div className="name">{user?.name}</div>
              <div className="role">{user?.role}</div>
            </div>
          </div>
          <div className="user-tools">
            <button className="side-icon" onClick={toggle} title={theme === "dark" ? "Light theme" : "Dark theme"} aria-label="Switch light / dark theme"><Icon name={theme === "dark" ? "sun" : "moon"} size={16} /></button>
            <button className="side-icon" onClick={logout} title="Log out" aria-label="Log out"><Icon name="logout" size={16} /></button>
          </div>
        </div>
      </nav>

      <div className="content" style={{ ["--banners" as any]: `${((s?.em.length || 0) > 0 ? 36 : 0) + (dangerMh.length > 0 ? 36 : 0) + (overdue.length > 0 ? 36 : 0) + (status.error ? 36 : 0)}px` }}>
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setDrawer(true)} aria-label="Open menu"><Icon name="menu" size={18} /></button>
          <div className="title">
            <span className="crumb">{crumb}</span>
            <span className="page">{pageTitle}</span>
          </div>
          <div className="right">
            <span className={"live-ind hide-sm" + (status.error ? " err" : "")} title="Data refreshes every 5 seconds">
              <i />{status.error ? "Server waking up…" : s ? `Live · ${fmtHM(s.at)}` : "Connecting…"}
            </span>
            <span className="src-btn" title="All data comes from the two real sensor nodes (NODE_1, NODE_2)">
              Live server <span className="hide-md">· real nodes</span>
            </span>
            <Link href="/alerts/" className="icon-btn" title="Open alerts" aria-label={`Open alerts: ${s?.open.length || 0}`}>
              <Icon name="bell" size={18} />{s && s.open.length > 0 && <span className="dot">{s.open.length}</span>}
            </Link>
            <Link href="/tasks/#sos" className={"btn-sos" + (s?.em.length ? " active" : "")} title="Emergency (SOS) log">
              <Icon name="sos" size={16} />{s?.em.length ? `SOS (${s.em.length})` : "SOS"}
            </Link>
          </div>
        </header>

        {sos && (
          <div className="banner sos" role="alert">
            <Icon name="sos" size={16} />
            <span className="grow">SOS from {sos.worker_name || sos.worker_id} ({sos.worker_id}) at {sos.manhole_id || "unknown manhole"} · {fmtT(sos.ts)}. Call now.</span>
            {sos.worker_phone && <a className="btn small" href={`tel:${sos.worker_phone}`}><Icon name="phone" size={14} />Call</a>}
            <Wa phone={sos.worker_phone} text="SafeSewer SOS: are you OK? Reply now." />
            {sosMap && <a href={sosMap} target="_blank" rel="noopener noreferrer">Open location</a>}
            {sos.manhole_id && <Link href={`/manhole/?id=${encodeURIComponent(sos.manhole_id)}`}>Manhole</Link>}
            <button className="btn small" onClick={() => resolve(sos.id)}>Mark handled</button>
          </div>
        )}
        {overdue.length > 0 && (
          <div className="banner danger" role="alert">
            <Icon name="danger" size={16} />
            <span className="grow">
              CLEANER NOT OUT: {overdue[0].worker_name || overdue[0].worker_id} ({overdue[0].worker_id}) at {overdue[0].manhole_id} since {hm(overdue[0].checkin_at)}
              {(() => { const l = minsLeft(overdue[0]); return l != null && l < 0 ? `, ${-l} min late` : ""; })()}
              {overdue.length > 1 ? ` (+${overdue.length - 1} more)` : ""}. Call now.
            </span>
            {overdue[0].worker_phone && <a className="btn small" href={`tel:${overdue[0].worker_phone}`}><Icon name="phone" size={14} />Call</a>}
            <Wa phone={overdue[0].worker_phone} text="SafeSewer: you have not tapped I\'M OUT. Are you OK?" />
            <Link href="/tasks/#onsite">On site now</Link>
          </div>
        )}
        {dangerMh.length > 0 && (
          <div className="banner danger" role="alert">
            <Icon name="danger" size={16} />
            <span className="grow">
              DANGER at {dangerMh.join(", ")}: {danger.slice(0, 2).map((a: any) => alertText(a).toLowerCase()).join(", ")}. Do not enter.
            </span>
            <Link href="/alerts/">View alerts</Link>
          </div>
        )}
        {status.error && (
          <div className="banner waking">
            <Icon name="info" size={14} />The free server sleeps when idle and takes about 1 minute to wake. Retrying every 5 s…
          </div>
        )}

        <main>{children}</main>
        <VisitPopups visits={s?.visits ?? null} />
        <SignupPopups workers={s?.workers ?? null} onBlock={async (id) => { await api.patch(`/workers/${encodeURIComponent(id)}`, { active: false }); toast(`${id} blocked. They can no longer sign in.`); refresh(); }} />

      </div>
    </div>
  );
}
