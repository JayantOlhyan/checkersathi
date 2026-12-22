"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { load, useRoleName } from "@/components/app/space";
import { Dialog, Field, Notice, Spinner } from "@/components/ui";
import { api, explain } from "@/lib/client";
import { useLocale, useT } from "@/lib/i18n";
import type { Department, Invitation, Person, Progress, SchoolClass } from "@/lib/school";
import { fmtDay } from "@/lib/util";

function useRun() {
  const t = useT(), router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const run = async (fn: () => Promise<unknown>, ok = t("Saved.", "सहेजा गया।")) => {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ tone: "ok", text: ok }); router.refresh(); return true; } catch (e) { setMsg({ tone: "error", text: explain(e, t) }); return false; } finally { setBusy(false); }
  };
  return { busy, run, note: msg && <Notice tone={msg.tone}>{msg.text}</Notice> };
}

/* ---------- overview ---------- */
export function SchoolSettings({ name, approval, principal }: { name: string; approval: "teacher" | "hod"; principal: boolean }) {
  const t = useT(), s = useRun();
  const [f, setF] = useState({ name, approval });
  return <form className="grid max-w-xl gap-4" onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) s.run(() => api("PATCH", "/api/school", principal ? f : { name: f.name })); }}>
    <h2 className="text-xl">{t("School settings", "स्कूल सेटिंग")}</h2>
    <Field label={t("School name", "स्कूल का नाम")}>{(p) => <input {...p} className="field" maxLength={100} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
    <Field label={t("Who approves a marked paper", "जाँची हुई कॉपी कौन स्वीकृत करे")} hint={principal ? t("With heads of department, nobody approves a paper they marked themselves.", "विभागाध्यक्ष चुनने पर कोई अपनी जाँची कॉपी ख़ुद स्वीकृत नहीं कर सकता।") : t("Only the principal can change this.", "इसे केवल प्रधानाचार्य बदल सकते हैं।")}>{(p) => <select {...p} className="field" disabled={!principal} value={f.approval} onChange={(e) => setF({ ...f, approval: e.target.value as "hod" })}><option value="teacher">{t("The class teacher", "कक्षा के शिक्षक")}</option><option value="hod">{t("A head of department", "विभागाध्यक्ष")}</option></select>}</Field>
    {s.note}<button className="btn btn-primary justify-self-start" disabled={s.busy}>{s.busy && <Spinner />}{t("Save", "सहेजें")}</button></form>;
}
export function LeaveSchool({ name }: { name: string }) {
  const t = useT();
  const [ask, setAsk] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return <section className="grid gap-3"><h2 className="text-xl">{t("Leave this school", "यह स्कूल छोड़ें")}</h2>
    <p className="text-soft">{t("You lose access at once. Papers you marked stay with the school under your name.", "आपकी पहुँच तुरंत बंद हो जाएगी। आपकी जाँची कॉपियाँ आपके नाम के साथ स्कूल के पास रहेंगी।")}</p>
    <button type="button" className="btn btn-line justify-self-start" onClick={() => setAsk(true)}>{t("Leave school", "स्कूल छोड़ें")}</button>
    <Dialog open={ask} onClose={() => setAsk(false)} title={t(`Leave ${name}?`, `${name} छोड़ें?`)}>{err && <Notice tone="error">{err}</Notice>}<p>{t("You need a new invitation to come back.", "वापस आने के लिए नया आमंत्रण चाहिए होगा।")}</p>
      <div className="flex gap-3"><button type="button" className="btn btn-danger" onClick={async () => { try { await api("POST", "/api/school/leave"); load("/workspaces"); } catch (e) { setErr(explain(e, t)); } }}>{t("Leave", "छोड़ें")}</button><button type="button" className="btn btn-quiet" onClick={() => setAsk(false)}>{t("Stay", "रहने दें")}</button></div></Dialog></section>;
}
export function ProgressTable({ rows }: { rows: Progress[] }) {
  const t = useT(), s = useRun();
  const [now] = useState(() => Date.now());
  const [erase, setErase] = useState<Progress | null>(null);
  const [f, setF] = useState({ title: "", reason: "" });
  if (!rows.length) return <p className="text-soft">{t("No exam is published yet.", "अभी कोई परीक्षा प्रकाशित नहीं है।")}</p>;
  const th = "py-2 pr-4 align-bottom font-semibold";
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-3">{s.note}<div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label={t("Progress by exam", "हर परीक्षा की प्रगति")}><table className="w-full text-left tabular-nums">
    <thead><tr className="border-b-2 border-ink"><th className={th}>{t("Exam", "परीक्षा")}</th><th className={th}>{t("Pupils", "विद्यार्थी")}</th><th className={th}>{t("Approved", "स्वीकृत")}</th><th className={th}>{t("In progress", "जारी")}</th><th className={th}>{t("Absent", "अनुपस्थित")}</th><th className={th}>{t("Average", "औसत")}</th><th className="sr-only">{t("Erase", "मिटाएँ")}</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.exam_id} className="border-b border-line"><td className="min-w-44 py-3 pr-4"><strong className="[overflow-wrap:anywhere]">{r.title}</strong><span className="block text-[.95rem] text-soft">{[r.class_name, r.subject, r.archived_at && t("archived", "संग्रहित")].filter(Boolean).join(", ")}</span></td>
      <td className="pr-4">{r.pupils}</td><td className="pr-4">{r.approved}</td><td className="pr-4">{r.waiting}</td><td className="pr-4">{r.absent}</td><td className="pr-4">{r.average === null ? "–" : `${Math.round(r.average)}%`}</td>
      <td>{r.archived_at && now - +new Date(r.archived_at) > 30 * 86400_000 && <button type="button" className="btn btn-quiet text-pencil" aria-label={t(`Erase ${r.title}`, `${r.title} मिटाएँ`)} onClick={() => { setF({ title: "", reason: "" }); setErase(r); }}>{t("Erase", "मिटाएँ")}</button>}</td></tr>)}</tbody></table></div>
    <p className="text-[.95rem] text-soft">{t("Averages show only once 5 papers are approved, so one pupil’s mark can’t be worked out. You see counts here, not papers.", "औसत तभी दिखता है जब 5 कॉपियाँ स्वीकृत हों, ताकि किसी एक विद्यार्थी के अंक पता न चलें। यहाँ केवल गिनती दिखती है, कॉपियाँ नहीं।")}</p>
    <Dialog open={!!erase} onClose={() => setErase(null)} title={t("Erase this exam for good?", "यह परीक्षा हमेशा के लिए मिटाएँ?")}>
      <p>{t("Every photo, mark and approval in it is removed. This can’t be undone. The school log keeps your reason and the number of papers.", "इसकी हर फ़ोटो, अंक और स्वीकृति हट जाएगी। इसे वापस नहीं लाया जा सकता। स्कूल के रिकॉर्ड में आपका कारण और कॉपियों की गिनती रहेगी।")}</p>
      <Field label={t(`Type “${erase?.title}” to confirm`, `पक्का करने के लिए “${erase?.title}” लिखें`)}>{(p) => <input {...p} className="field" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />}</Field>
      <Field label={t("Reason", "कारण")}>{(p) => <input {...p} className="field" maxLength={300} value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />}</Field>
      <button type="button" className="btn btn-danger justify-self-start" disabled={s.busy || f.title.trim() !== erase?.title || f.reason.trim().length < 3} onClick={async () => { await s.run(() => api("DELETE", `/api/school/exams/${erase!.exam_id}`, f), t("Exam erased.", "परीक्षा मिटा दी गई।")); setErase(null); }}>{t("Erase for good", "हमेशा के लिए मिटाएँ")}</button></Dialog></div>;
}

/* ---------- people ---------- */
export function InviteForm({ principal, classes, departments }: { principal: boolean; classes: SchoolClass[]; departments: Department[] }) {
  const t = useT(), role = useRoleName(), s = useRun();
  const [f, setF] = useState({ email: "", role: "teacher", department_id: "", class_id: "" });
  const [link, setLink] = useState<{ url: string; email: string; days: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const roles = principal ? ["teacher", "hod", "admin", "principal"] : ["teacher"];
  return <section className="panel grid gap-4 p-5"><h2 className="text-xl">{t("Invite someone", "किसी को बुलाएँ")}</h2>
    <form className="grid gap-4 sm:grid-cols-2" noValidate onSubmit={async (e) => {
      e.preventDefault(); setLink(null); setCopied(false);
      await s.run(async () => {
        const r = await api<{ token: string; days: number }>("POST", "/api/school/invitations", { email: f.email.trim(), role: f.role, department_id: f.role === "hod" ? f.department_id || null : null, class_id: f.role === "teacher" ? f.class_id || null : null });
        setLink({ url: `${location.origin}/join#${r.token}`, email: f.email.trim(), days: r.days }); setF({ ...f, email: "" });
      }, t("Invitation made.", "आमंत्रण बन गया।"));
    }}>
      <Field label={t("Their email", "उनका ईमेल")}>{(p) => <input {...p} className="field" type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />}</Field>
      <Field label={t("Role", "भूमिका")}>{(p) => <select {...p} className="field" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{roles.map((r) => <option key={r} value={r}>{role(r)}</option>)}</select>}</Field>
      {f.role === "hod" && <Field label={t("Department", "विभाग")} hint={departments.length ? undefined : t("Add a department first.", "पहले विभाग जोड़ें।")}>{(p) => <select {...p} className="field" value={f.department_id} onChange={(e) => setF({ ...f, department_id: e.target.value })}><option value="">{t("Choose", "चुनें")}</option>{departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}</Field>}
      {f.role === "teacher" && <Field label={t("Class they teach (optional)", "उनकी कक्षा (वैकल्पिक)")}>{(p) => <select {...p} className="field" value={f.class_id} onChange={(e) => setF({ ...f, class_id: e.target.value })}><option value="">{t("Decide later", "बाद में तय करेंगे")}</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select>}</Field>}
      <div className="sm:col-span-2"><button className="btn btn-primary" disabled={s.busy || !f.email.trim() || (f.role === "hod" && !f.department_id)}>{s.busy && <Spinner />}{t("Make invitation link", "आमंत्रण लिंक बनाएँ")}</button></div></form>
    {!link && s.note}
    {link && <div className="grid gap-3 rounded-ctl bg-sage p-4" role="status"><p><strong>{t(`Send this link to ${link.email} yourself.`, `यह लिंक ${link.email} को आप ख़ुद भेजें।`)}</strong> {t(`It is shown only once, works for ${link.days} days, and only for that address. CheckerSathi does not email it.`, `यह केवल एक बार दिखेगा, ${link.days} दिन चलेगा और केवल उसी पते के लिए है। CheckerSathi इसे ईमेल नहीं करता।`)}</p>
      <input readOnly aria-label={t("Invitation link", "आमंत्रण लिंक")} className="field" value={link.url} onFocus={(e) => e.target.select()} />
      <button type="button" className="btn btn-line justify-self-start" onClick={async () => { try { await navigator.clipboard.writeText(link.url); setCopied(true); } catch { setCopied(false); } }}>{copied ? t("Copied", "कॉपी हो गया") : t("Copy link", "लिंक कॉपी करें")}</button></div>}</section>;
}
export function Invitations({ list }: { list: Invitation[] }) {
  const t = useT(), l = useLocale(), role = useRoleName(), s = useRun();
  if (!list.length) return s.note;
  return <section className="grid gap-3"><h2 className="text-xl">{t("Waiting invitations", "बाकी आमंत्रण")}</h2>{s.note}
    <ul className="divide-y divide-line border-y border-line">{list.map((i) => <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span className="min-w-0"><strong className="block [overflow-wrap:anywhere]">{i.email}</strong><span className="text-soft">{[role(i.role), i.scope].filter(Boolean).join(", ")}. {i.expired ? t("Expired", "समय ख़त्म") : t(`Until ${fmtDay(i.expires_at, l)}`, `${fmtDay(i.expires_at, l)} तक`)}</span></span>
      <button type="button" className="btn btn-quiet" disabled={s.busy} aria-label={t(`Cancel the invitation for ${i.email}`, `${i.email} का आमंत्रण रद्द करें`)} onClick={() => s.run(() => api("DELETE", `/api/school/invitations/${i.id}`), t("Invitation cancelled.", "आमंत्रण रद्द हुआ।"))}>{t("Cancel", "रद्द करें")}</button></li>)}</ul></section>;
}
export function PersonCard({ x, principal, classes, departments }: { x: Person; principal: boolean; classes: SchoolClass[]; departments: Department[] }) {
  const t = useT(), role = useRoleName(), s = useRun();
  const [open, setOpen] = useState(false);
  const [add, setAdd] = useState("");
  const [gone, setGone] = useState(false);
  const act = (body: object, ok?: string) => s.run(() => api("PATCH", `/api/school/people/${x.id}`, body), ok);
  const has = (r: string) => x.roles.some((g) => g.role === r);
  const left = classes.filter((c) => !x.classes.some((y) => y.id === c.id));
  const gives = principal && !x.me;
  const options = [
    ...(x.me ? [] : left.map((c) => [`c:${c.id}`, t(`Teach ${c.label}`, `${c.label} पढ़ाएँ`)])),
    ...(gives ? [...departments.filter((d) => !x.roles.some((g) => g.department === d.name)).map((d) => [`h:${d.id}`, t(`Head of ${d.name}`, `${d.name} के विभागाध्यक्ष`)]), ...(has("admin") ? [] : [["r:admin", role("admin")]]), ...(has("principal") ? [] : [["r:principal", role("principal")]])] : []),
  ];
  const chip = "inline-flex min-h-11 items-center gap-1 rounded-full bg-sage pl-4 font-semibold";
  const cross = (label: string, body: object) => <button type="button" className="grid size-11 place-items-center rounded-full hover:bg-lime" aria-label={label} disabled={s.busy} onClick={() => act(body)}>×</button>;
  return <li className="py-4">
    <div className="flex flex-wrap items-center justify-between gap-3"><span className="min-w-0"><strong className="block text-lg [overflow-wrap:anywhere]">{x.name || x.email}{x.me && ` (${t("you", "आप")})`}</strong>{x.name && <span className="block text-soft [overflow-wrap:anywhere]">{x.email}</span>}
      <span className="block">{[...x.roles.map((g) => (g.department ? `${role(g.role)}, ${g.department}` : role(g.role))), ...x.classes.map((c) => c.label)].join(" · ") || t("No role or class yet", "अभी कोई भूमिका या कक्षा नहीं")}</span></span>
      <span className="flex items-center gap-2">{x.status === "suspended" && <span className="rounded-full bg-amber px-3 py-1 font-semibold">{t("Paused", "रोका हुआ")}</span>}<button type="button" className="btn btn-line" aria-expanded={open} aria-label={t(`Change ${x.name || x.email}`, `${x.name || x.email} बदलें`)} onClick={() => setOpen(!open)}>{t("Change", "बदलें")}</button></span></div>
    {open && <div className="mt-4 grid gap-4 rounded-ctl border border-line p-4">{s.note}
      <div className="flex flex-wrap gap-2">{x.roles.map((g) => { const label = g.department ? `${role(g.role)}, ${g.department}` : role(g.role); return <span key={g.id} className={`${chip} ${gives || x.me ? "" : "pr-4"}`}>{label}{(gives || x.me) && cross(t(`Remove role: ${label}`, `भूमिका हटाएँ: ${label}`), { action: "take", grant_id: g.id })}</span>; })}
        {x.classes.map((c) => <span key={c.id} className={chip}>{c.label}{cross(t(`Remove class: ${c.label}`, `कक्षा हटाएँ: ${c.label}`), { action: "unassign", class_id: c.id })}</span>)}</div>
      {options.length > 0 && x.status === "active" && <div className="flex flex-wrap items-end gap-3"><Field label={t("Add a class or role", "कक्षा या भूमिका जोड़ें")}>{(p) => <select {...p} className="field" value={add} onChange={(e) => setAdd(e.target.value)}><option value="">{t("Choose", "चुनें")}</option>{options.map(([v, label]) => <option key={v} value={v}>{label}</option>)}</select>}</Field>
        <button type="button" className="btn btn-primary" disabled={!add || s.busy} onClick={async () => { const [k, id] = [add[0], add.slice(2)]; if (await act(k === "c" ? { action: "assign", class_id: id } : k === "h" ? { action: "give", role: "hod", department_id: id } : { action: "give", role: id })) setAdd(""); }}>{t("Add", "जोड़ें")}</button></div>}
      {x.me && <p className="text-soft">{t("You can give up your own roles here, but not add any. Someone else has to do that.", "यहाँ आप अपनी भूमिका छोड़ सकते हैं, जोड़ नहीं सकते। यह कोई और करेगा।")}</p>}
      {x.manage && <div className="flex flex-wrap gap-3 border-t border-line pt-4"><button type="button" className="btn btn-line" disabled={s.busy} onClick={() => act({ action: x.status === "active" ? "suspend" : "restore" })}>{x.status === "active" ? t("Pause access", "पहुँच रोकें") : t("Restore access", "पहुँच लौटाएँ")}</button><button type="button" className="btn btn-quiet text-pencil" onClick={() => setGone(true)}>{t("Remove from school", "स्कूल से हटाएँ")}</button></div>}</div>}
    <Dialog open={gone} onClose={() => setGone(false)} title={t(`Remove ${x.name || x.email}?`, `${x.name || x.email} को हटाएँ?`)}><p>{t("They lose access at once, with every role and class. Papers they marked stay. They need a new invitation to come back.", "उनकी पहुँच, भूमिकाएँ और कक्षाएँ तुरंत हट जाएँगी। उनकी जाँची कॉपियाँ रहेंगी। वापस आने के लिए नया आमंत्रण चाहिए।")}</p>
      <div className="flex gap-3"><button type="button" className="btn btn-danger" disabled={s.busy} onClick={async () => { await act({ action: "remove" }); setGone(false); }}>{t("Remove", "हटाएँ")}</button><button type="button" className="btn btn-quiet" onClick={() => setGone(false)}>{t("Keep", "रहने दें")}</button></div></Dialog></li>;
}

/* ---------- departments ---------- */
export function Departments({ list, classes }: { list: Department[]; classes: SchoolClass[] }) {
  const t = useT(), s = useRun();
  const [name, setName] = useState("");
  return <div className="grid gap-6">{s.note}
    <form className="flex flex-wrap items-end gap-3" onSubmit={async (e) => { e.preventDefault(); if (name.trim() && (await s.run(() => api("POST", "/api/school/departments", { name })))) setName(""); }}>
      <Field label={t("New department", "नया विभाग")}>{(p) => <input {...p} className="field" maxLength={60} placeholder={t("Mathematics", "गणित")} value={name} onChange={(e) => setName(e.target.value)} />}</Field><button className="btn btn-primary" disabled={s.busy || !name.trim()}>{t("Add department", "विभाग जोड़ें")}</button></form>
    {list.length ? <ul className="divide-y divide-line border-y border-line">{list.map((d) => <Dept key={`${d.id}${d.name}`} d={d} classes={classes} />)}</ul> : <p className="text-soft">{t("No departments yet. A head of department can read the papers of every class in it.", "अभी कोई विभाग नहीं। विभागाध्यक्ष अपने विभाग की हर कक्षा की कॉपियाँ पढ़ सकते हैं।")}</p>}</div>;
}
function Dept({ d, classes }: { d: Department; classes: SchoolClass[] }) {
  const t = useT(), s = useRun();
  const [name, setName] = useState(d.name);
  const [ask, setAsk] = useState(false);
  const patch = (body: object) => s.run(() => api("PATCH", `/api/school/departments/${d.id}`, body));
  return <li className="grid gap-4 py-5">{s.note}
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); patch({ action: "rename", name }); }}><Field label={t("Name", "नाम")}>{(p) => <input {...p} className="field" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      {name.trim() !== d.name && <button className="btn btn-line" disabled={s.busy || !name.trim()}>{t("Rename", "नाम बदलें")}</button>}<button type="button" className="btn btn-quiet" onClick={() => setAsk(true)}>{t(`Close ${d.name}`, `${d.name} बंद करें`)}</button></form>
    <fieldset><legend className="mb-2 font-semibold">{t(`Classes in ${d.name}`, `${d.name} की कक्षाएँ`)}</legend>{classes.length ? <div className="flex flex-wrap gap-x-6">{classes.map((c) => <label key={c.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-action" disabled={s.busy} checked={d.classes.includes(c.id)} onChange={(e) => patch({ action: e.target.checked ? "link" : "unlink", class_id: c.id })} />{c.label}</label>)}</div> : <p className="text-soft">{t("Add classes first.", "पहले कक्षाएँ जोड़ें।")}</p>}</fieldset>
    <Dialog open={ask} onClose={() => setAsk(false)} title={t(`Close ${d.name}?`, `${d.name} बंद करें?`)}><p>{t("Its heads can no longer read or approve papers through it. Classes and papers stay.", "इसके विभागाध्यक्ष अब इसके ज़रिए कॉपियाँ पढ़ या स्वीकृत नहीं कर सकेंगे। कक्षाएँ और कॉपियाँ रहेंगी।")}</p><button type="button" className="btn btn-danger justify-self-start" disabled={s.busy} onClick={async () => { await patch({ action: "close" }); setAsk(false); }}>{t("Close", "बंद करें")}</button></Dialog></li>;
}
