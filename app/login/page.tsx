"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { setSource } from "@/lib/api";
import Icon from "@/components/Icon";

export default function Login() {
  const { api, login } = useApp();
  const router = useRouter();
  const [username, setU] = useState("");
  const [password, setP] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sim = api.source === "sim";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(null);
    try { await login(username.trim(), password); router.replace("/"); }
    catch (x: any) {
      setErr(x.status === 401 ? "Wrong username or password." : x.status === 404 ? "The backend does not have admin login yet." : `Could not reach the backend. If it was asleep, wait about a minute and try again. (${x.message})`);
    } finally { setBusy(false); }
  }
  return (
    <div className="login-bg">
      <form onSubmit={submit} className="card login-card">
        <div className="brandrow">
          <span style={{ width: 48, height: 48, borderRadius: 12, background: "var(--teal-100)", color: "var(--teal-900)", display: "grid", placeItems: "center" }}><Icon name="logo" size={28} /></span>
          <div><b>SafeSewer</b><span className="small muted">Admin dashboard</span></div>
        </div>
        <p className="muted" style={{ margin: 0 }}>For municipal admins and supervisors. Cleaners use the mobile app.</p>
        <label className="field">Username<input autoFocus autoComplete="username" value={username} onChange={(e) => setU(e.target.value)} /></label>
        <label className="field">Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setP(e.target.value)} /></label>
        <label className="field">Data source
          <select value={api.source} onChange={(e) => setSource(e.target.value as any)}>
            <option value="live">Live backend (online)</option>
            <option value="sim">Built-in simulator (offline practice)</option>
          </select></label>
        {err && <div className="note" style={{ margin: 0, background: "var(--danger-bg)", borderLeftColor: "var(--danger)" }}>{err}</div>}
        <button className="btn" disabled={busy || !username || !password}>{busy ? (sim ? "Signing in…" : "Signing in… (a sleeping server can take about 1 minute)") : "Sign in"}</button>
        {sim ? <p className="small muted" style={{ margin: 0 }}>Simulator demo accounts: <b>admin / admin123</b> or <b>supervisor / super123</b>. These work in the simulator only.</p>
          : <p className="small muted" style={{ margin: 0 }}>The free live server sleeps when idle. The first sign-in can take about a minute.</p>}
      </form>
    </div>
  );
}
