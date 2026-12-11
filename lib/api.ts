// Talks to the live backend, or to the built-in simulator (for video practice).
// Choice is kept in the browser (localStorage). URL ?source=sim or ?source=live, or ?api=<url>, override it.
import { DEFAULT_API_BASE } from "./config";
import { createMock } from "./mock-api";

export type Source = "live" | "sim";
let mock: { handle: (m: string, p: string, b?: any) => Promise<any> } | null = null;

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
  window.location.reload();
}

export function makeApi(source: Source, base: string) {
  async function call(method: string, path: string, body?: any) {
    if (source === "sim") {
      if (!mock) mock = createMock();
      return mock.handle(method, path, body);
    }
    const res = await fetch(base + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`${method} ${path} -> HTTP ${res.status}`);
    return res.json();
  }
  return {
    source,
    base,
    get: (p: string) => call("GET", p),
    post: (p: string, b?: any) => call("POST", p, b || {}),
    href: (p: string) => (source === "sim" ? null : base + p),
  };
}
export type Api = ReturnType<typeof makeApi>;
