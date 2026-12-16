// Talks to the live backend, or to the built-in simulator (for video practice).
// Choice is kept in the browser (localStorage). URL ?source=sim or ?source=live, or ?api=<url>, override it.
import { DEFAULT_API_BASE } from "./config";
import { createMock } from "./mock-api";
import { clearSession, getToken } from "./auth";

export type Source = "live" | "sim";
let mock: { handle: (m: string, p: string, b?: any, t?: string | null) => Promise<any> } | null = null;

export function readSource(): { source: Source; base: string } {
  if (typeof window === "undefined") return { source: "live", base: DEFAULT_API_BASE };
  const q = new URLSearchParams(window.location.search);
  const api = q.get("api");
  if (api) localStorage.setItem("ss_api", api.replace(/\/$/, ""));
  const src = q.get("source");
  if (src === "sim" || src === "live") localStorage.setItem("ss_source", src);
  return {
    source: (localStorage.getItem("ss_source") as Source) || "live",
    base: localStorage.getItem("ss_api") || DEFAULT_API_BASE,
  };
}

export function setSource(s: Source) {
  localStorage.setItem("ss_source", s);
  clearSession(); // a login belongs to one data source
  window.location.reload();
}

export class ApiError extends Error { status: number; constructor(status: number, msg: string) { super(msg); this.status = status; } }

function onUnauthorized() {
  clearSession();
  if (!window.location.pathname.startsWith("/login")) window.location.href = "/login/";
}

export function makeApi(source: Source, base: string) {
  // Downloads need the login token, so a plain <a href> link would get a 401.
  async function download(path: string, filename: string) {
    const token = getToken();
    const res = await fetch(base + path, { headers: token ? { Authorization: "Bearer " + token } : {} });
    if (res.status === 401) onUnauthorized();
    if (!res.ok) throw new ApiError(res.status, res.status === 403 ? "You don't have permission for this." : `Download failed (HTTP ${res.status})`);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function call(method: string, path: string, body?: any) {
    const token = getToken();
    const isLogin = path.startsWith("/auth/admin/login");
    if (source === "sim") {
      if (!mock) mock = createMock();
      try { return await mock.handle(method, path, body, token); }
      catch (e: any) {
        if (e.status === 401 && !isLogin) onUnauthorized();
        throw new ApiError(e.status || 500, e.message);
      }
    }
    const headers: Record<string, string> = {};
    if (body) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = "Bearer " + token;
    const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 401 && !isLogin) onUnauthorized();
    if (!res.ok) {
      let msg = `${method} ${path} -> HTTP ${res.status}`;
      try { const j = await res.json(); if (j && j.detail && typeof j.detail === "string") msg = j.detail; } catch {}
      throw new ApiError(res.status, res.status === 403 ? "You don't have permission for this." : msg);
    }
    return res.json();
  }
  return {
    source,
    base,
    get: (p: string) => call("GET", p),
    post: (p: string, b?: any) => call("POST", p, b || {}),
    download,
  };
}
export type Api = ReturnType<typeof makeApi>;
