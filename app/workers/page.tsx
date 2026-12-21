"use client";
// Cleaners: add / edit the people who sign in to the mobile app (phone + password),
// block unknown sign-ups, and check the server setup.
import { useState } from "react";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, Loading, PageHead } from "@/components/ui";
import Icon from "@/components/Icon";

const LANG: Record<string, string> = { mr: "Marathi", hi: "Hindi", en: "English" };
const DEMO = ["+919876543210", "9876543210"];
type Form = { id?: string; name: string; phone: string; pin: string; lang: string; supervisor_phone: string };
const EMPTY: Form = { name: "", phone: "", pin: "", lang: "mr", supervisor_phone: "" };

const digits = (s: string) => s.replace(/\D/g, "");
const phoneOk = (s: string) => digits(s).length === 10 || (digits(s).length === 12 && digits(s).startsWith("91"));
const plus91 = (s: string) => { const d = digits(s); return d.length === 10 ? "+91" + d : d ? "+" + d : ""; };

export default function Workers() {
  const { api, toast } = useApp();
  const list = usePoll((a) => a.get("/workers"), [], { live: false });
  const sec = usePoll((a) => a.get("/config/security").catch(() => null), [], { live: false });
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const set = (k: keyof Form) => (e: any) => setForm({ ...(form as Form), [k]: e.target.value });
  const editing = !!form?.id;
  const pinOk = (p: string) => /^\d{4,6}$/.test(p);
  const valid = form && form.name.trim() && phoneOk(form.phone) && (editing ? !form.pin || pinOk(form.pin) : pinOk(form.pin))
    && (!form.supervisor_phone || phoneOk(form.supervisor_phone));

  async function save() {
    if (!form) return;
    setBusy(true); setErr(null);
    const body: any = { name: form.name.trim(), phone: plus91(form.phone), lang: form.lang, supervisor_phone: form.supervisor_phone ? plus91(form.supervisor_phone) : undefined };
    if (form.pin) body.pin = form.pin;
    try {
      if (editing) await api.patch(`/workers/${encodeURIComponent(form.id!)}`, body);
      else await api.post("/workers", body);
      toast(editing ? "Cleaner updated" : `Cleaner added. They sign in with ${body.phone} and their password.`);
      setForm(null); list.reload();
    } catch (e: any) {
      setErr(e.status === 409 ? "Another cleaner already has this phone number." : String(e.message || e));
    } finally { setBusy(false); }
  }

  const workers = list.data || [];

  return (
    <>
      <PageHead title="Cleaners" sub="People who sign in to the cleaner app with their phone number and password.">
        <button className="btn" onClick={() => { setErr(null); setForm(form && !form.id ? null : { ...EMPTY }); }}>
          <Icon name="plus" size={16} />{form && !form.id ? "Close form" : "Add cleaner"}</button>
      </PageHead>

      {sec.data && (() => {
        const c = sec.data;
        const items: [boolean, string, string][] = [
          [!!c.supervisor_phone_set, "Admin phone number (SUPERVISOR_PHONE) set", "Add SUPERVISOR_PHONE in Render → Environment."],
          [!c.device_keys_default, "Sensor node keys changed from the public defaults", "Anyone could post fake readings. Change DEVICE_KEYS in Render and in both nodes' secrets.h together."],
          [!!c.app_secret_set, "APP_SECRET set (logins survive restarts)", "Set a long random APP_SECRET in Render."],
          [!!c.admin_password_set, "Admin password set", "Set a long ADMIN_PASSWORD in Render."],
        ];
        return (
          <div className="card" style={{ marginBottom: 14 }}>
            <div className="card-head"><Icon name="info" size={18} /><h2>Server setup check</h2><span className="small muted">From the live server. No secret values are shown.</span></div>
            <div className="stack" style={{ gap: 6 }}>{items.map(([ok, l, fix]) => (
              <div key={l} className="row" style={{ gap: 8, alignItems: "flex-start" }}>
                {ok ? <Chip s="no_alert" label="OK" /> : <Chip s="warning" label="To do" />}
                <span className="small"><b>{l}</b>{!ok && <span className="muted"> · {fix}</span>}</span>
              </div>))}</div>
          </div>);
      })()}

      {form && (
        <div className="card newtask" style={{ marginBottom: 14 }}>
          <div className="card-head"><h2>{editing ? `Edit ${form.id}` : "Add cleaner"}</h2><span className="spacer" />
            <button className="icon-btn" aria-label="Close" onClick={() => setForm(null)}>×</button></div>
          <div className="wk-form">
            <label>Name<input className="pk-input" value={form.name} onChange={set("name")} placeholder="e.g. Ramesh Pawar" /></label>
            <label>Phone number (sign-in)<input className="pk-input" value={form.phone} onChange={set("phone")} placeholder="10 digits, e.g. 98xxxxxxxx" inputMode="tel" />
              {form.phone && !phoneOk(form.phone) && <span className="bad">Enter 10 digits</span>}</label>
            <label>{editing ? "New password (leave empty to keep)" : "Password (4-6 digits)"}
              <input className="pk-input" value={form.pin} onChange={set("pin")} placeholder="1234" inputMode="numeric" maxLength={6} />
              <span className="muted small">The app suggests 1234 for first sign-in. A different one per cleaner is safer.</span>
              {form.pin && !pinOk(form.pin) && <span className="bad">4 to 6 digits</span>}</label>
            <label>App language<select className="pk-input" value={form.lang} onChange={set("lang")}>
              {Object.entries(LANG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Supervisor phone<input className="pk-input" value={form.supervisor_phone} onChange={set("supervisor_phone")} placeholder="10 digits" inputMode="tel" /></label>
          </div>
          {err && <div className="nt-warn" style={{ marginTop: 10 }}><Icon name="danger" size={16} />{err}</div>}
          <div className="nt-foot">
            <span className="spacer" />
            <button className="btn ghost" onClick={() => setForm(null)}>Cancel</button>
            <button className="btn" disabled={!valid || busy} onClick={save}><Icon name="check" size={16} />{busy ? "Saving…" : editing ? "Save changes" : "Add cleaner"}</button>
          </div>
        </div>
      )}

      {!list.data ? <Loading error={list.error} /> : (
        <div className="card">
          <div className="table-wrap"><table>
            <thead><tr><th>Cleaner</th><th>Account</th><th>Phone (sign-in)</th><th>Language</th><th>Supervisor</th><th></th></tr></thead>
            <tbody>{workers.map((w: any) => {
              const demo = DEMO.includes(w.phone);
              return (
                <tr key={w.id}>
                  <td><b>{w.name}</b><br /><span className="small muted">{w.id}</span></td>
                  <td>{w.active === false ? <Chip s="danger" label="Blocked" /> : <Chip s="no_alert" label="Active" />}
                    <br /><span className="small muted">{w.source === "self_signup" ? "Signed up in app" : "Added by admin"}{w.created_at ? ` · ${new Date(w.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}` : ""}</span></td>
                  <td style={{ whiteSpace: "nowrap" }}>{w.phone}{demo && <><br /><Chip s="warning" label="Demo number: change it" /></>}</td>
                  <td>{LANG[w.lang] || w.lang}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{w.supervisor_phone || "-"}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn small ghost" onClick={() => { setErr(null); setForm({ id: w.id, name: w.name, phone: w.phone, pin: "", lang: w.lang || "mr", supervisor_phone: w.supervisor_phone || "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>{" "}
                    <a className="btn small ghost" href={`tel:${w.phone}`}><Icon name="phone" size={14} />Call</a>{" "}
                    <button className={"btn small" + (w.active === false ? " ghost" : " danger")} onClick={async () => {
                      await api.patch(`/workers/${encodeURIComponent(w.id)}`, { active: w.active === false });
                      toast(w.active === false ? `${w.id} unblocked` : `${w.id} blocked. They can no longer sign in.`); list.reload();
                    }}>{w.active === false ? "Unblock" : "Block"}</button>
                  </td>
                </tr>);
            })}</tbody>
          </table></div>
        </div>
      )}
    </>
  );
}
