"use client";
// Cleaners: add / edit the people who sign in to the mobile app (phone + password),
// block unknown sign-ups, and check the server setup.
import { useState } from "react";
import { useApp, usePoll } from "@/components/AppContext";
import { Chip, Loading, PageHead } from "@/components/ui";
import Icon from "@/components/Icon";
import { Wa } from "@/components/SiteVisits";

const LANG: Record<string, string> = { mr: "Marathi", hi: "Hindi", en: "English" };
type Form = { id?: string; name: string; phone: string; pin: string; lang: string; supervisor_phone: string };
const EMPTY: Form = { name: "", phone: "", pin: "", lang: "mr", supervisor_phone: "" };

const digits = (s: string) => s.replace(/\D/g, "");
const phoneOk = (s: string) => digits(s).length === 10 || (digits(s).length === 12 && digits(s).startsWith("91"));
const plus91 = (s: string) => { const d = digits(s); return d.length === 10 ? "+91" + d : d ? "+" + d : ""; };

export default function Workers() {
  const { api, toast } = useApp();
  const list = usePoll((a) => a.get("/workers"), [], { live: false });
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
            <thead><tr><th>User ID</th><th>Name</th><th>Contact</th><th>Language</th><th>Joined</th><th></th></tr></thead>
            <tbody>{workers.map((w: any) => {
              return (
                <tr key={w.id}>
                  <td className="mono"><b>{w.id}</b></td>
                  <td>{w.name}{w.active === false && <> <Chip s="danger" label="Blocked" /></>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{w.phone}</td>
                  <td>{LANG[w.lang] || w.lang}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{w.created_at ? new Date(w.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }) : "-"}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn small ghost" onClick={() => { setErr(null); setForm({ id: w.id, name: w.name, phone: w.phone, pin: "", lang: w.lang || "mr", supervisor_phone: w.supervisor_phone || "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Edit</button>{" "}
                    <a className="btn small ghost" href={`tel:${w.phone}`}><Icon name="phone" size={14} />Call</a>{" "}
                    <Wa phone={w.phone} />{" "}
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
