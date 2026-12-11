"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { makeApi, readSource, Api } from "@/lib/api";
import { CONFIG } from "@/lib/config";
import { clearSession, getUser, saveSession, User } from "@/lib/auth";

type Ctx = { api: Api; limits: any; tick: number; refresh: () => void; toast: (m: string) => void; ready: boolean;
  user: User | null; login: (username: string, password: string) => Promise<void>; logout: () => void };
const AppCtx = createContext<Ctx>(null as any);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [api, setApi] = useState<Api | null>(null);
  const [limits, setLimits] = useState<any>(CONFIG.limits);
  const [tick, setTick] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const timer = useRef<any>(null);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    const { source, base } = readSource();
    const a = makeApi(source, base);
    setApi(a);
    setUser(getUser());
    a.get("/config/limits").then((l) => l && l.water_level_fraction_of_depth && setLimits(l)).catch(() => {});
    const id = setInterval(() => setTick((t) => t + 1), CONFIG.pollMs);
    return () => clearInterval(id);
  }, []);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const toast = useCallback((m: string) => {
    setToastMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToastMsg(null), 3500);
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const r = await api!.post("/auth/admin/login", { username, password });
    saveSession(r.token, r.user);
    setUser(r.user);
  }, [api]);
  const logout = useCallback(() => {
    clearSession();
    setUser(null);
    window.location.href = "/login/";
  }, []);

  if (!api) return <p className="muted" style={{ padding: 20 }}>Loading…</p>;
  return (
    <AppCtx.Provider value={{ api, limits, tick, refresh, toast, ready: true, user, login, logout }}>
      {children}
      {toastMsg && <div className="toast">{toastMsg}</div>}
    </AppCtx.Provider>
  );
}

/** Fetch data now, then again every poll tick (5 s). */
export function usePoll<T = any>(fetcher: (api: Api) => Promise<T>, deps: any[] = [], { live = true } = {}) {
  const { api, tick } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    fetcher(api).then((d) => { if (alive) { setData(d); setError(null); } }).catch((e) => alive && setError(String(e.message || e)));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, live ? tick : 0, n, ...deps]);
  return { data, error, reload: () => setN((x) => x + 1) };
}
