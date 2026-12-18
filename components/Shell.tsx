"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isStaff } from "@/lib/auth";
import { useApp, usePoll } from "./AppContext";
import { setSource } from "@/lib/api";
import { alertText, fmtHM, fmtT } from "./ui";
import Icon from "./Icon";

type NavItem = { href: string; label: string; icon: string };
const NAV: [string, NavItem[]][] = [
  ["Monitor", [
    { href: "/", label: "Overview & map", icon: "map" },
    { href: "/manholes/", label: "Manholes", icon: "manhole" },
    { href: "/alerts/", label: "Alerts", icon: "bell" },
  ]],
  ["Operations", [
    { href: "/tasks/", label: "Tasks & workers", icon: "tasks" },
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
  ]],
];
const SCEN_TARGET: Record<string, string> = { blockage: "MH-PN-002", gas_rise: "MH-PN-001" };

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
  const [scen, setScen] = useState("normal");
  useEffect(() => { setCollapsed(localStorage.getItem("ss_side") === "collapsed"); }, []);
  const toggleSide = () => { const c = !collapsed; setCollapsed(c); localStorage.setItem("ss_side", c ? "collapsed" : "open"); };

  const status = usePoll(async (a) => {
    const [open, sim, em] = await Promise.all([
      a.get("/alerts?status=open"), a.get("/sim/status").catch(() => null), a.get("/emergencies").catch(() => []),
    ]);
    return { open, sim, em: (em || []).filter((e: any) => e.status === "open"), at: Date.now() };
  });
  const s = status.data;
  const simName = s?.sim?.scenario;
  useEffect(() => { if (simName) setScen(simName); }, [simName]);
  const isSim = api.source === "sim";
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/manholes/" && path.startsWith("/manhole/")));
  const here = NAV.flatMap(([g, items]) => items.map((i) => ({ ...i, group: g }))).find((i) => active(i.href));
  const pageTitle = path.startsWith("/manhole/") ? "Manhole profile" : here?.label || "SafeSewer";
  const crumb = path.startsWith("/manhole/") ? "Monitor / Manholes" : here ? here.group : "";
  const danger = (s?.open || []).filter((a: any) => a.level === "danger");
  const dangerMh = Array.from(new Set(danger.map((a: any) => a.manhole_id)));

  async function startScenario() {
    await api.post("/sim/scenario", { scenario: scen, manhole_id: SCEN_TARGET[scen] });
    toast(scen === "blockage" && isSim ? "Blockage started (jumps 35 min into the event to keep the demo short)" : "Scenario started: " + scen.replace("_", " "));
    refresh();
  }
  async function sos() {
    const w = (await api.get("/workers").catch(() => []))[0];
    await api.post("/emergency", { worker_id: w ? w.id : "W-001", manhole_id: "MH-PN-001", lat: 18.5308, lon: 73.8474 });
    refresh();
  }
  async function resolve(id: any) { await api.post(`/emergencies/${id}/resolve`, {}); toast("SOS marked handled and logged"); refresh(); }

  const [demoOpen, setDemoOpen] = useState(false);
  useEffect(() => { setDemoOpen(false); }, [path]);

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

      <div className="content" style={{ ["--banners" as any]: `${((s?.em.length || 0) > 0 ? 36 : 0) + (dangerMh.length > 0 ? 36 : 0) + (status.error && !isSim ? 36 : 0)}px` }}>
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setDrawer(true)} aria-label="Open menu"><Icon name="menu" size={18} /></button>
          <div className="title">
            <span className="crumb">{crumb}</span>
            <span className="page">{pageTitle}</span>
          </div>
          <div className="right">
            <span className={"live-ind hide-sm" + (status.error ? " err" : "")} title="Data refreshes every 5 seconds">
              <i />{status.error ? (isSim ? "Problem: " + status.error : "Server waking up…") : s ? `Live · ${fmtHM(s.at)}` : "Connecting…"}
            </span>
            <div style={{ position: "relative" }}>
              <button className={"src-btn" + (isSim ? " sim" : "")} onClick={() => staff && setDemoOpen(!demoOpen)} title="Data source and demo controls" aria-expanded={demoOpen}>
                {isSim ? "Simulator" : "Live server"} <span className="hide-md">· simulated data</span>{staff && <span aria-hidden>▾</span>}
              </button>
              {demoOpen && <div className="pop-scrim" onClick={() => setDemoOpen(false)} />}
              {demoOpen && staff && (
                <div className="popover" role="dialog" aria-label="Data source and demo controls">
                  <label className="field">Data source
                    <select value={api.source} onChange={(e) => setSource(e.target.value as any)}>
                      <option value="live">Live backend (online)</option>
                      <option value="sim">Built-in simulator (offline practice)</option>
                    </select>
                  </label>
                  <label className="field">Demo scenario
                    <select value={scen} onChange={(e) => setScen(e.target.value)}>
                      <option value="normal">Normal day</option>
                      <option value="rain_surge">Rain surge</option>
                      <option value="blockage">Blockage at MH-PN-002</option>
                      <option value="gas_rise">Gas rise at MH-PN-001</option>
                      {isSim && <option value="node_offline">Node MH-PN-002 offline</option>}
                    </select>
                  </label>
                  <div className="row">
                    <button className="btn small" onClick={startScenario}><Icon name="play" size={14} />Start scenario</button>
                    <button className="btn small ghost" onClick={sos}>Simulate SOS</button>
                  </div>
                  {s?.sim && (
                    <div className="small muted">
                      Running: {String(s.sim.scenario).replace("_", " ")}
                      {s.sim.started_at ? " since " + fmtHM(Date.parse(s.sim.started_at)) : ""}
                      {s.sim.target ? ` (${s.sim.target})` : ""}
                    </div>
                  )}
                  <div className="small muted">All data shown is simulated until real sensor nodes are connected.</div>
                </div>
              )}
            </div>
            <Link href="/alerts/" className="icon-btn" title="Open alerts" aria-label={`Open alerts: ${s?.open.length || 0}`}>
              <Icon name="bell" size={18} />{s && s.open.length > 0 && <span className="dot">{s.open.length}</span>}
            </Link>
            <Link href="/tasks/#sos" className={"btn-sos" + (s?.em.length ? " active" : "")} title="Emergency (SOS) log">
              <Icon name="sos" size={16} />{s?.em.length ? `SOS (${s.em.length})` : "SOS"}
            </Link>
          </div>
        </header>

        {s && s.em.length > 0 && (
          <div className="banner sos" role="alert">
            <Icon name="sos" size={16} />
            <span className="grow">SOS from {s.em[0].worker_id} near {s.em[0].manhole_id || "unknown manhole"} · {fmtT(s.em[0].ts)}. Call the worker and supervisor now.</span>
            <button className="btn small" onClick={() => resolve(s.em[0].id)}>Mark handled</button>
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
        {status.error && !isSim && (
          <div className="banner waking">
            <Icon name="info" size={14} />The free server sleeps when idle and takes about 1 minute to wake. Retrying every 5 s…
          </div>
        )}

        <main>{children}</main>

        <footer className="safety">
          <Icon name="danger" size={14} style={{ color: "var(--danger)", flex: "none" }} />
          <span><b>Never permission to enter.</b> Gas = raw sensor values, not ppm. Use a certified gas detector and follow your supervisor. Prototype, not field tested.</span>
        </footer>
      </div>
    </div>
  );
}
