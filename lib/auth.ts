// Login session kept in this browser. The server decides what each role may do;
// hiding buttons here is only for convenience, not security.
export type User = { id: string; name: string; role: "admin" | "supervisor" | string; username?: string };

export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem("ss_token"));
export const getUser = (): User | null => {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(localStorage.getItem("ss_user") || "null"); } catch { return null; }
};
export function saveSession(token: string, user: User) {
  localStorage.setItem("ss_token", token);
  localStorage.setItem("ss_user", JSON.stringify(user));
}
export function clearSession() {
  localStorage.removeItem("ss_token");
  localStorage.removeItem("ss_user");
}
// Same rule as the backend: admins and supervisors are staff and may use the whole dashboard.
export const isStaff = (u: User | null) => !!u && (u.role === "admin" || u.role === "supervisor");
