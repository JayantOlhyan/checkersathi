"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { LanguageToggle } from "@/components/public/header";
import { Dialog, Field, Logo, Notice, Spinner } from "@/components/ui";
import type { Plan, Sub } from "@/lib/admin";
import { api, explain } from "@/lib/client";
import { useLocale, useT } from "@/lib/i18n";
import { fmtDay, rupees, toPaise } from "@/lib/util";

export function AdminNav({ email }: { email: string }) {
  const t = useT(), path = usePathname();
  const items = [["/admin", t("Clients", "ग्राहक"), path === "/admin" || path.startsWith("/admin/clients")], ["/admin/plans", t("Plans", "प्लान"), path === "/admin/plans"], ["/admin/log", t("Log", "रिकॉर्ड"), path === "/admin/log"], ["/app", t("Back to app", "ऐप पर लौटें"), false]] as const;
  return <header className="border-b border-line"><div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3">
    <div className="flex items-center gap-3"><Link href="/admin" aria-label={t("CheckerSathi admin", "CheckerSathi एडमिन")}><Logo /></Link><span className="rounded-full bg-forest px-3 py-0.5 text-[.9rem] font-semibold text-white" title={email}>{t("Admin", "एडमिन")}</span></div>
    <LanguageToggle /></div>
    <nav aria-label={t("Admin", "एडमिन")} className="wrap flex gap-1 overflow-x-auto">{items.map(([h, label, on]) => <Link key={h} href={h} aria-current={on ? "page" : undefined} className={`flex min-h-12 shrink-0 items-center border-b-[3px] px-3 font-semibold sm:px-4 ${on ? "border-forest" : "border-transparent text-soft hover:text-ink"}`}>{label}</Link>)}</nav></header>;
}

export function AccessChip({ until, paid }: { until: Date | null; paid: Date | null }) {
  const t = useT(), l = useLocale();
  const [now] = useState(() => Date.now());
  const onPlan = paid && +new Date(paid) > now;
  const [text, look] = onPlan ? [t(`Plan until ${fmtDay(paid, l)}`, `प्लान ${fmtDay(paid, l)} तक`), "bg-lime"]
    : !until ? [t("Free for now", "अभी मुफ़्त"), "bg-[#eeeee2]"]
    : +new Date(until) > now ? [t(`Trial until ${fmtDay(until, l)}`, `ट्रायल ${fmtDay(until, l)} तक`), "bg-sage"] : [t("Access ended", "पहुँच ख़त्म"), "bg-amber"];
  return <span className={`rounded-full px-3 py-1 text-[.9rem] font-semibold ${look}`}>{text}</span>;
}

function useSave() {
  const t = useT(), router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg(null);
    try { await fn(); setMsg({ tone: "ok", text: ok }); router.refresh(); return true; } catch (e) { setMsg({ tone: "error", text: explain(e, t) }); return false; } finally { setBusy(false); }
  };
  return { busy, msg, setMsg, run, note: msg && <Notice tone={msg.tone}>{msg.text}</Notice> };
}
const plain = (paise: number | null) => (paise === null ? "" : String(paise / 100));

export function GrantPlan({ client, plans }: { client: string; plans: Plan[] }) {
  const t = useT(), l = useLocale();
  const s = useSave();
  const [plan, setPlan] = useState(plans[0]?.id ?? "");
  const [paid, setPaid] = useState(plain(plans[0]?.price_paise ?? null));
  const [ref, setRef] = useState("");
  const [id, setId] = useState(() => crypto.randomUUID());
  if (!plans.length) return <p className="text-soft">{t("No plan is on sale. Turn one on under Plans.", "कोई प्लान चालू नहीं है। ‘प्लान’ में एक चालू करें।")}</p>;
  const amount = toPaise(paid);
  return <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); if (amount === null) return s.setMsg({ tone: "error", text: t("Enter the amount paid. Use 0 if it was free.", "मिली राशि लिखें। मुफ़्त दिया हो तो 0 लिखें।") }); if (await s.run(() => api("POST", `/api/admin/clients/${client}/plans`, { id, plan, paid_paise: amount, reference: ref }), t("Plan added.", "प्लान जुड़ गया।"))) { setId(crypto.randomUUID()); setRef(""); } }}>
    <fieldset><legend className="mb-1.5 font-semibold">{t("Plan", "प्लान")}</legend><div className="flex flex-wrap gap-2">{plans.map((p) => <label key={p.id} className="inline-flex min-h-12 items-center gap-2 rounded-ctl border border-control bg-surface px-4 font-semibold has-checked:border-forest has-checked:bg-lime"><input type="radio" name="plan" className="size-5 accent-forest" checked={plan === p.id} onChange={() => { setPlan(p.id); setPaid(plain(p.price_paise)); }} />{l === "hi" ? p.name_hi : p.name_en}</label>)}</div></fieldset>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Amount paid (₹)", "मिली राशि (₹)")} hint={t("0 if you gave it free", "मुफ़्त दिया हो तो 0")}>{(p) => <input {...p} className="field" inputMode="decimal" value={paid} onChange={(e) => setPaid(e.target.value)} />}</Field>
      <Field label={t("Payment reference (optional)", "भुगतान संदर्भ (वैकल्पिक)")} hint={t("Such as a UPI number", "जैसे UPI नंबर")}>{(p) => <input {...p} className="field" maxLength={120} value={ref} onChange={(e) => setRef(e.target.value)} />}</Field></div>
    {s.note}<button className="btn btn-primary justify-self-start" disabled={s.busy}>{s.busy && <Spinner />}{t("Add plan", "प्लान जोड़ें")}</button></form>;
}

export function Subs({ client, subs, plans }: { client: string; subs: (Sub & { reference: string; by: string | null })[]; plans: Plan[] }) {
  const t = useT(), l = useLocale();
  const s = useSave();
  const [ask, setAsk] = useState<Sub | null>(null);
  const [now] = useState(() => Date.now());
  const name = (x: Sub) => { const p = plans.find((y) => y.id === x.plan_id); return p ? (l === "hi" ? p.name_hi : p.name_en) : t(`${x.days} days`, `${x.days} दिन`); };
  if (!subs.length) return <p className="text-soft">{t("None yet.", "अभी कोई नहीं।")}</p>;
  return <>{s.note}<ul className="divide-y divide-line border-y border-line">{subs.map((x) => <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
    <div className="min-w-0"><p className="font-semibold">{name(x)}, {rupees(x.paid_paise)}{x.cancelled_at && <span className="text-pencil"> · {t("cancelled", "रद्द")}</span>}</p><p className="text-[.95rem] text-soft [overflow-wrap:anywhere]">{t(`${fmtDay(x.starts_at, l, true)} to ${fmtDay(x.ends_at, l, true)}`, `${fmtDay(x.starts_at, l, true)} से ${fmtDay(x.ends_at, l, true)}`)}{x.reference && ` · ${x.reference}`}</p></div>
    {!x.cancelled_at && +new Date(x.ends_at) > now && <button type="button" className="btn btn-quiet" onClick={() => setAsk(x)}>{t("Cancel plan", "प्लान रद्द करें")}</button>}</li>)}</ul>
    <Dialog open={!!ask} onClose={() => setAsk(null)} title={t("Cancel this plan now?", "यह प्लान अभी रद्द करें?")}><p>{t("It stops straight away. This does not refund the payment. Any plan after it moves forward.", "यह तुरंत रुक जाएगा। पैसा इससे वापस नहीं होता। इसके बाद का प्लान आगे आ जाएगा।")}</p>
      <div className="flex flex-wrap gap-3"><button type="button" className="btn btn-danger" disabled={s.busy} onClick={async () => { await s.run(() => api("DELETE", `/api/admin/clients/${client}/plans/${ask!.id}`), t("Plan cancelled.", "प्लान रद्द हुआ।")); setAsk(null); }}>{t("Cancel plan", "प्लान रद्द करें")}</button><button type="button" className="btn btn-quiet" onClick={() => setAsk(null)}>{t("Keep it", "रहने दें")}</button></div></Dialog></>;
}

export function PlanForm({ plan }: { plan: Plan }) {
  const t = useT(), l = useLocale();
  const s = useSave();
  const [f, setF] = useState({ name_en: plan.name_en, name_hi: plan.name_hi, days: String(plan.days), price: plain(plan.price_paise), active: plan.active });
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const price = f.price.trim() ? toPaise(f.price) : null;
    if (f.price.trim() && price === null) return s.setMsg({ tone: "error", text: t("Enter a price such as 49 or 49.50.", "दाम लिखें, जैसे 49 या 49.50।") });
    void s.run(() => api("PUT", `/api/admin/plans/${plan.id}`, { name_en: f.name_en, name_hi: f.name_hi, days: Number(f.days), price_paise: price, active: f.active }), t("Saved.", "सहेजा गया।"));
  };
  return <form className="panel grid gap-4 p-5" onSubmit={save} aria-label={plan.name_en}><h2 className="text-xl">{l === "hi" ? plan.name_hi : plan.name_en}</h2>
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("Name in English", "अंग्रेज़ी नाम")}>{(p) => <input {...p} className="field" maxLength={40} required value={f.name_en} onChange={(e) => setF({ ...f, name_en: e.target.value })} />}</Field>
      <Field label={t("Name in Hindi", "हिन्दी नाम")}>{(p) => <input {...p} className="field" maxLength={40} required value={f.name_hi} onChange={(e) => setF({ ...f, name_hi: e.target.value })} />}</Field>
      <Field label={t("Days", "दिन")}>{(p) => <input {...p} className="field" type="number" min={1} max={400} required value={f.days} onChange={(e) => setF({ ...f, days: e.target.value })} />}</Field>
      <Field label={t("Price (₹)", "दाम (₹)")} hint={plan.price_paise === null ? t("Not decided. Teachers don’t see this plan yet.", "तय नहीं। शिक्षकों को यह प्लान अभी नहीं दिखता।") : undefined}>{(p) => <input {...p} className="field" inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />}</Field></div>
    <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="size-5 accent-forest" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />{t("On sale", "बिक्री चालू")}</label>
    {s.note}<button className="btn btn-line justify-self-start" disabled={s.busy}>{t("Save plan", "प्लान सहेजें")}</button></form>;
}

export function BillingForm({ charging, trial, how }: { charging: boolean; trial: number; how: string }) {
  const t = useT();
  const s = useSave();
  const [f, setF] = useState({ on: charging, trial: String(trial), how });
  return <form className="panel grid gap-4 p-5" onSubmit={(e) => { e.preventDefault(); void s.run(() => api("PUT", "/api/admin/billing", { charging: f.on, trial_days: Number(f.trial), how_to_pay: f.how }), t("Saved.", "सहेजा गया।")); }}>
    <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="size-5 accent-forest" checked={f.on} onChange={(e) => setF({ ...f, on: e.target.checked })} />{t("Charge for scanning new papers", "नई कॉपियाँ स्कैन करने का शुल्क लें")}</label>
    <p className="text-soft">{t("When this is on, a teacher without a trial or a plan can’t scan new papers. They can still mark, export and delete what they already have. People who joined earlier get the full trial from the day you turn it on.", "यह चालू होने पर बिना ट्रायल या प्लान वाला शिक्षक नई कॉपी स्कैन नहीं कर सकता। पुरानी कॉपियाँ जाँच, निकाल और हटा सकता है। पहले से जुड़े लोगों को चालू करने के दिन से पूरा ट्रायल मिलता है।")}</p>
    <Field label={t("Free trial (days)", "मुफ़्त ट्रायल (दिन)")}>{(p) => <input {...p} className="field max-w-32" type="number" min={0} max={90} required value={f.trial} onChange={(e) => setF({ ...f, trial: e.target.value })} />}</Field>
    <Field label={t("How to pay", "भुगतान कैसे करें")} hint={t("Teachers see this on their plan page. Include how to reach you.", "शिक्षकों को यह प्लान पन्ने पर दिखता है। संपर्क का तरीका भी लिखें।")}>{(p) => <textarea {...p} className="field" rows={3} maxLength={500} value={f.how} onChange={(e) => setF({ ...f, how: e.target.value })} />}</Field>
    {s.note}<button className="btn btn-primary justify-self-start" disabled={s.busy}>{t("Save charging", "शुल्क सहेजें")}</button></form>;
}
