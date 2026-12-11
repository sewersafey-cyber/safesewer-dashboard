"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { isStaff } from "@/lib/auth";
import { useApp, usePoll } from "./AppContext";
import { setSource } from "@/lib/api";
import { fmtHM, fmtT, SimTag } from "./ui";

const NAV: [string, string][] = [
  ["/", "🗺️ Overview & map"], ["/manholes/", "🕳️ Manholes"], ["/alerts/", "🚨 Alerts"], ["/tasks/", "🧹 Tasks & workers"],
  ["/network/", "🔀 Which changed first"], ["/health/", "📈 DRP & SHI"], ["/methane/", "🔥 Methane hotspots"],
  ["/compare/", "⚖️ Before / after"], ["/devices/", "🔋 Device health"], ["/reports/", "📄 Reports & audit"],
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

function LoggedIn({ children, path }: { children: React.ReactNode; path: string }) {
  const { api, refresh, toast, user, logout } = useApp();
  const staff = isStaff(user);
  const [clock, setClock] = useState("");
  const [scen, setScen] = useState("normal");
  useEffect(() => { const id = setInterval(() => setClock(new Date().toLocaleString("en-IN", { hour12: false })), 1000); return () => clearInterval(id); }, []);

  const status = usePoll(async (a) => {
    const [open, sim, em] = await Promise.all([
      a.get("/alerts?status=open"), a.get("/sim/status").catch(() => null), a.get("/emergencies").catch(() => []),
    ]);
    return { open, sim, em: (em || []).filter((e: any) => e.status === "open") };
  });
  const s = status.data;
  const simName = s?.sim?.scenario;
  useEffect(() => { if (simName) setScen(simName); }, [simName]);
  const isSim = api.source === "sim";
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href) || (href === "/manholes/" && path.startsWith("/manhole/")));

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
  async function resolve(id: any) { await api.post(`/emergencies/${id}/resolve`, {}); refresh(); }

  return (
    <>
      <header className="topbar">
        <div className="brand">SafeSewer <span className="muted">Admin</span></div>
        {isSim ? <span className="badge sim">BUILT-IN SIMULATOR</span> : <span className="badge live-api">LIVE BACKEND</span>}
        <span className="badge sim">SIMULATED DATA</span>
        <span className="muted small">{clock}</span>
        <span className={"live" + (status.error ? " err" : "")} style={{ marginLeft: "auto" }}>
          {status.error ? (isSim ? "● problem: " + status.error : "● backend not answering yet (a sleeping free server can take about 1 minute to wake). Retrying…") : s ? "● live (updates every 5 s)" : "● connecting…"}
        </span>
        <span className="small">👤 {user.name} <span className="muted">({user.role})</span></span>
        <button className="btn small ghost" style={{ color: "#fff", borderColor: "#7f93ad" }} onClick={logout}>Log out</button>
      </header>
      {s && s.em.length > 0 && (
        <div className="sos">
          🆘 EMERGENCY from {s.em[0].worker_id} near {s.em[0].manhole_id || "unknown manhole"} at {fmtT(s.em[0].ts)} <SimTag x={s.em[0]} />
          <span className="spacer" />
          <button className="btn small" onClick={() => resolve(s.em[0].id)}>Mark handled</button>
        </div>
      )}
      <div className="layout">
        <nav className="side">
          {NAV.map(([href, label]) => (
            <Link key={href} href={href} className={active(href) ? "active" : ""}>
              {label}
              {href === "/alerts/" && s && s.open.length > 0 && <span className="pill">{s.open.length}</span>}
            </Link>
          ))}
          {staff && <div className="demo-box">
            <div className="small strong">Data source</div>
            <select value={api.source} onChange={(e) => setSource(e.target.value as any)}>
              <option value="live">Live backend (online)</option>
              <option value="sim">Built-in simulator (offline practice)</option>
            </select>
            <div className="small strong" style={{ marginTop: 6 }}>Demo scenario</div>
            <select value={scen} onChange={(e) => setScen(e.target.value)}>
              <option value="normal">Normal day</option>
              <option value="rain_surge">Rain surge</option>
              <option value="blockage">Blockage at MH-PN-002</option>
              <option value="gas_rise">Gas rise at MH-PN-001</option>
              {isSim && <option value="node_offline">Node MH-PN-002 offline</option>}
            </select>
            <button className="btn small" onClick={startScenario}>Start scenario</button>
            <button className="btn small ghost" onClick={sos}>Simulate cleaner SOS</button>
            {s?.sim && (
              <div className="small muted">
                Running: {String(s.sim.scenario).replace("_", " ")}
                {s.sim.started_at ? " since " + fmtHM(Date.parse(s.sim.started_at)) : ""}
                {s.sim.target ? ` (${s.sim.target})` : ""}
              </div>
            )}
          </div>}
        </nav>
        <main>{children}</main>
      </div>
      <footer className="safety">
        ⚠️ This system never says a manhole is safe to enter. MQ sensors give raw trend values, not gas concentration (not ppm). Do not enter. Follow your supervisor and use a certified gas detector.
      </footer>
    </>
  );
}
