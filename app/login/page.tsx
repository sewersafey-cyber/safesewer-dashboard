"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppContext";
import { setSource } from "@/lib/api";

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
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#12263f" }}>
      <form onSubmit={submit} className="card" style={{ width: 360, display: "flex", flexDirection: "column", gap: 10 }}>
        <div><div className="brand" style={{ fontSize: 22 }}>SafeSewer <span className="muted">Admin</span></div>
          <p className="small muted" style={{ margin: "4px 0 0" }}>For municipal admins and supervisors. Cleaners use the mobile app.</p></div>
        <label>Username<br /><input autoFocus autoComplete="username" style={{ width: "100%" }} value={username} onChange={(e) => setU(e.target.value)} /></label>
        <label>Password<br /><input type="password" autoComplete="current-password" style={{ width: "100%" }} value={password} onChange={(e) => setP(e.target.value)} /></label>
        {err && <div className="status danger" style={{ whiteSpace: "normal" }}>{err}</div>}
        <button className="btn" disabled={busy || !username || !password}>{busy ? "Signing in…" : "Sign in"}</button>
        <label className="small">Data source<br />
          <select style={{ width: "100%" }} value={api.source} onChange={(e) => setSource(e.target.value as any)}>
            <option value="live">Live backend (online)</option>
            <option value="sim">Built-in simulator (offline practice)</option>
          </select></label>
        {sim && <p className="small muted" style={{ margin: 0 }}>Simulator demo accounts: <b>admin / admin123</b> or <b>supervisor / super123</b>. These work in the simulator only.</p>}
      </form>
    </div>
  );
}
