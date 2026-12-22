"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Field, Notice, Spinner } from "@/components/ui";
import { api, ApiError, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";

export function SignIn({ mode, next }: { mode: "in" | "up" | "recover"; next: string }) {
  const t = useT();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [terms, setTerms] = useState(false);
  const [sent, setSent] = useState<{ local: boolean; until: number } | null>(null);
  const [code, setCode] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const codeBox = useRef<HTMLInputElement>(null);
  const wait = sent ? Math.max(0, Math.ceil((sent.until - now) / 1000)) : 0;

  useEffect(() => { if (!sent) return; codeBox.current?.focus(); const i = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(i); }, [sent]);

  async function send() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ resend_in: number; local: boolean }>("POST", "/api/auth/code", { email });
      setNow(Date.now()); setSent({ local: r.local, until: Date.now() + r.resend_in * 1000 }); setCode("");
    } catch (e) {
      setErr(e instanceof ApiError && e.code === "invalid" ? t("Enter a full email address, like name@school.in.", "पूरा ईमेल पता लिखें, जैसे name@school.in।") : explain(e, t));
    }
    setBusy(false);
  }
  async function verify(c: string) {
    if (busy) return;
    setBusy(true); setErr(null);
    try {
      const r = await api<{ onboarded: boolean }>("POST", "/api/auth/verify", { email, code: c, terms });
      router.replace(r.onboarded || next.startsWith("/admin") ? next : "/onboarding"); router.refresh();
    } catch (e) { setErr(explain(e, t)); setBusy(false); codeBox.current?.select(); }
  }

  const title = mode === "up" ? t("Create your account", "अपना खाता बनाएँ") : mode === "recover" ? t("Get back into your account", "अपने खाते में लौटें") : t("Sign in", "साइन इन करें");
  if (sent) return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); if (/^\d{6}$/.test(code)) verify(code); else setErr(t("The code has 6 digits.", "कोड में 6 अंक होते हैं।")); }}>
      <div><h1 className="text-3xl">{t("Enter the code", "कोड डालें")}</h1>
        <p className="mt-2 text-soft [overflow-wrap:anywhere]">{t(`For ${email}. It works for 10 minutes.`, `${email} के लिए। यह 10 मिनट तक चलेगा।`)}</p></div>
      {sent.local && <Notice>{t("Email is not set up on this server, so the code is printed in the terminal where the app is running.", "इस सर्वर पर ईमेल चालू नहीं है, इसलिए कोड उस टर्मिनल में दिखेगा जहाँ ऐप चल रहा है।")}</Notice>}
      <Field label={t("6-digit code", "6 अंकों का कोड")} error={err}>
        {(p) => <input {...p} ref={codeBox} className="field text-center font-semibold tabular-nums tracking-[.4em]" inputMode="numeric" autoComplete="one-time-code" value={code}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setCode(v); setErr(null); if (v.length === 6) verify(v); }} />}
      </Field>
      <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}{t("Verify", "जाँचें")}</button>
      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className="btn btn-quiet" disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? t(`Send again in ${wait}s`, `${wait} सेकंड में फिर भेजें`) : t("Send a new code", "नया कोड भेजें")}</button>
        <button type="button" className="btn btn-quiet" onClick={() => { setSent(null); setErr(null); }}>{t("Change address", "पता बदलें")}</button>
      </div>
    </form>
  );
  return (
    <form className="grid gap-5" noValidate onSubmit={(e) => { e.preventDefault(); if (mode === "up" && !terms) return setErr(t("Tick the box to accept the terms and privacy page.", "शर्तें और गोपनीयता स्वीकार करने के लिए निशान लगाएँ।")); send(); }}>
      <div><h1 className="text-3xl">{title}</h1>
        <p className="mt-2 text-soft">{mode === "recover" ? t("There is no password to reset. We send a fresh code to your email, and that signs you in.", "यहाँ कोई पासवर्ड नहीं है। हम आपके ईमेल पर नया कोड भेजते हैं और उसी से आप साइन इन होते हैं।") : t("We send a 6-digit code to your email. No password to remember.", "हम आपके ईमेल पर 6 अंकों का कोड भेजते हैं। कोई पासवर्ड याद नहीं रखना।")}</p></div>
      <Field label={t("Email", "ईमेल")} error={err}>{(p) => <input {...p} className="field" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} />}</Field>
      {mode === "up" && <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-action" checked={terms} onChange={(e) => { setTerms(e.target.checked); setErr(null); }} />
        <span>{t("I accept the ", "मुझे ")}<Link className="link" href="/terms">{t("terms", "शर्तें")}</Link>{t(" and the ", " और ")}<Link className="link" href="/privacy">{t("privacy page", "गोपनीयता पन्ना")}</Link>{t(".", " स्वीकार हैं।")}</span></label>}
      <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}{t("Send code", "कोड भेजें")}</button>
      <p className="text-soft">{mode === "up" ? <>{t("Already have an account?", "पहले से खाता है?")} <Link className="link" href="/sign-in">{t("Sign in", "साइन इन")}</Link></> : <>{t("New to CheckerSathi?", "CheckerSathi पर नए हैं?")} <Link className="link" href="/sign-up">{t("Create account", "खाता बनाएँ")}</Link></>}</p>
      {mode === "in" && <p><Link className="link" href="/recover">{t("Trouble signing in?", "साइन इन में परेशानी?")}</Link></p>}
    </form>
  );
}
