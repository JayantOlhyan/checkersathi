"use client";
import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { pendingInvite } from "@/components/app/space";
import { Field, Logo, Notice, Spinner } from "@/components/ui";
import { api, explain } from "@/lib/client";
import { useLocale, useT } from "@/lib/i18n";
import type { ClassRow } from "@/lib/service";

type U = { name: string; feedback: "en" | "hi"; step: number; increment: 1 | 2 | 4; terms: boolean };
export function Onboarding({ user, classes }: { user: U; classes: ClassRow[] }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [step, setStep] = useState(user.step);
  const [name, setName] = useState(user.name);
  const [feedback, setFeedback] = useState(user.feedback);
  const [terms, setTerms] = useState(user.terms);
  const [cls, setCls] = useState({ name: "", section: "", subject: "" });
  const [inc, setInc] = useState(user.increment);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const invited = useSyncExternalStore(() => () => {}, pendingInvite, () => null);
  const h = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else h.current?.focus(); }, [step]);

  async function run(fn: () => Promise<void>) { setBusy(true); setErr(null); try { await fn(); } catch (e) { setErr(explain(e, t)); } setBusy(false); }
  const go = (n: number, extra: object = {}) => run(async () => { await api("PATCH", "/api/me", { onboarding: { step: n, increment: inc }, ...extra }); setStep(n); });
  const finish = (to: string) => run(async () => { await api("PATCH", "/api/me", { finish: true }); router.push(to); router.refresh(); });
  const language = (l: "en" | "hi") => run(async () => { await api("PATCH", "/api/me", { ui_locale: l }); router.refresh(); });
  const seg = (on: boolean) => `btn flex-1 border-control has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-action ${on ? "bg-forest text-white" : "bg-surface"}`;
  const total = 4;

  return (
    <main id="main" className="mx-auto grid min-h-dvh w-full max-w-lg content-start gap-8 px-4 py-6">
      <div className="flex items-center justify-between"><Logo /><span className="text-soft">{t(`Step ${step + 1} of ${total}`, `चरण ${step + 1}/${total}`)}</span></div>
      <div className="flex gap-1.5" aria-hidden>{Array.from({ length: total }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? "bg-forest" : "bg-line"}`} />)}</div>
      {err && <Notice tone="error">{err}</Notice>}

      {step === 0 && <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); if (!terms) return setErr(t("Accept the terms and privacy page to continue.", "आगे बढ़ने के लिए शर्तें और गोपनीयता स्वीकार करें।")); go(1, { name, feedback_locale: feedback, ...(user.terms ? {} : { accept_terms: true }) }); }}>
        <h1 ref={h} tabIndex={-1} className="text-3xl outline-none">{t("Welcome. What should we call you?", "स्वागत है। हम आपको क्या कहकर बुलाएँ?")}</h1>
        <Field label={t("Your name (optional)", "आपका नाम (वैकल्पिक)")}>{(p) => <input {...p} className="field" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <fieldset><legend className="mb-2 font-semibold">{t("Screen language", "स्क्रीन की भाषा")}</legend><div className="flex gap-3">
          {(["en", "hi"] as const).map((l) => <label key={l} className={seg(locale === l)}><input type="radio" name="ui" className="sr-only" checked={locale === l} onChange={() => language(l)} />{l === "en" ? "English" : "हिन्दी"}</label>)}</div></fieldset>
        <fieldset><legend className="mb-2 font-semibold">{t("Language for comments to pupils", "विद्यार्थियों को टिप्पणी की भाषा")}</legend><div className="flex gap-3">
          {(["en", "hi"] as const).map((l) => <label key={l} className={seg(feedback === l)}><input type="radio" name="fb" className="sr-only" checked={feedback === l} onChange={() => setFeedback(l)} />{l === "en" ? "English" : "हिन्दी"}</label>)}</div></fieldset>
        {!user.terms && <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-action" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
          <span>{t("I accept the ", "मुझे ")}<Link className="link" target="_blank" href="/terms">{t("terms", "शर्तें")}</Link>{t(" and the ", " और ")}<Link className="link" target="_blank" href="/privacy">{t("privacy page", "गोपनीयता पन्ना")}</Link>{t(".", " स्वीकार हैं।")}</span></label>}
        <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}{t("Continue", "आगे बढ़ें")}</button>
      </form>}

      {step === 1 && <div className="grid gap-6">
        <h1 ref={h} tabIndex={-1} className="text-3xl outline-none">{t("Your workspace", "आपका कार्यक्षेत्र")}</h1>
        <p className="flex items-start gap-3 rounded-ctl bg-sage p-4"><Check aria-hidden className="mt-1 shrink-0" size={20} /><span><strong>{t("Teaching independently.", "स्वतंत्र रूप से।")}</strong> {t("Your classes and papers are private to this account.", "आपकी कक्षाएँ और कॉपियाँ केवल इसी खाते में दिखती हैं।")}</span></p>
        <p className="text-soft">{t("If your school uses CheckerSathi, it sends you an invitation link. School classes stay separate from these.", "आपका स्कूल CheckerSathi इस्तेमाल करता है तो वह आपको आमंत्रण लिंक भेजेगा। स्कूल की कक्षाएँ इनसे अलग रहती हैं।")}</p>
        <Nav back={() => go(0)} next={() => go(2)} busy={busy} />
      </div>}

      {step === 2 && <form className="grid gap-6" onSubmit={(e) => { e.preventDefault(); run(async () => {
        if (cls.name.trim()) { await api("POST", "/api/classes", cls); setCls({ name: "", section: "", subject: "" }); }
        await api("PATCH", "/api/me", { onboarding: { step: 3, increment: inc } }); setStep(3); router.refresh();
      }); }}>
        <h1 ref={h} tabIndex={-1} className="text-3xl outline-none">{t("Add a class you teach", "जो कक्षा पढ़ाते हैं उसे जोड़ें")}</h1>
        {classes.length > 0 && <p className="rounded-ctl bg-sage p-4">{t("Added:", "जुड़ी हुई:")} {classes.map((c) => `${c.name} ${c.section}`.trim()).join(", ")}</p>}
        <div className="grid grid-cols-[2fr_1fr] gap-3">
          <Field label={t("Class", "कक्षा")}>{(p) => <input {...p} className="field" placeholder={t("Class 8", "कक्षा 8")} maxLength={40} value={cls.name} onChange={(e) => setCls({ ...cls, name: e.target.value })} />}</Field>
          <Field label={t("Section", "अनुभाग")}>{(p) => <input {...p} className="field" placeholder="A" maxLength={20} value={cls.section} onChange={(e) => setCls({ ...cls, section: e.target.value })} />}</Field></div>
        <Field label={t("Subject", "विषय")}>{(p) => <input {...p} className="field" placeholder={t("Mathematics", "गणित")} maxLength={60} value={cls.subject} onChange={(e) => setCls({ ...cls, subject: e.target.value })} />}</Field>
        <Field label={t("Smallest mark you give", "सबसे छोटा अंक जो आप देते हैं")} hint={t("You can change this for each exam.", "हर परीक्षा में इसे बदल सकते हैं।")}>{(p) => <select {...p} className="field" value={inc} onChange={(e) => setInc(Number(e.target.value) as 1 | 2 | 4)}><option value={1}>1</option><option value={2}>½</option><option value={4}>¼</option></select>}</Field>
        <Nav back={() => go(1)} busy={busy} skip={() => go(3)} />
      </form>}

      {step === 3 && <div className="grid gap-6">
        <h1 ref={h} tabIndex={-1} className="text-3xl outline-none">{t("Ready to start", "शुरू करने के लिए तैयार")}</h1>
        <p className="text-soft">{t("Page photos go from this phone to the CheckerSathi server and nowhere else. The camera is asked for only when you scan.", "पन्नों की फ़ोटो इस फ़ोन से केवल CheckerSathi सर्वर पर जाती हैं। कैमरे की अनुमति केवल स्कैन करते समय माँगी जाएगी।")}</p>
        {invited && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => finish("/join")}>{t("Continue to your school’s invitation", "स्कूल के आमंत्रण पर जाएँ")}<ArrowRight size={18} aria-hidden /></button>}
        <button type="button" className={`btn ${invited ? "btn-line" : "btn-primary"}`} disabled={busy} onClick={() => finish(classes.length ? "/app/exams/new" : "/app/classes")}>{busy && <Spinner />}{classes.length ? t("Set up my first exam", "पहली परीक्षा तैयार करें") : t("Add a class first", "पहले कक्षा जोड़ें")}<ArrowRight size={18} aria-hidden /></button>
        <button type="button" className="btn btn-line" disabled={busy} onClick={() => finish("/demo")}>{t("Try the sample paper first", "पहले नमूना कॉपी देखें")}</button>
        <button type="button" className="btn btn-quiet justify-self-start" onClick={() => go(2)}>{t("Back", "वापस")}</button>
      </div>}
    </main>
  );
}
function Nav({ back, next, skip, busy }: { back: () => void; next?: () => void; skip?: () => void; busy: boolean }) {
  const t = useT();
  return <div className="grid gap-3"><button type={next ? "button" : "submit"} className="btn btn-primary" disabled={busy} onClick={next}>{busy && <Spinner />}{t("Continue", "आगे बढ़ें")}</button>
    <div className="flex justify-between"><button type="button" className="btn btn-quiet" onClick={back}>{t("Back", "वापस")}</button>{skip && <button type="button" className="btn btn-quiet" onClick={skip}>{t("Skip for now", "अभी छोड़ें")}</button>}</div></div>;
}
