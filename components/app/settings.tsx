"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog, Field, Notice, Spinner } from "@/components/ui";
import { GoogleButton } from "@/components/public/sign-in";
import { api, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";

export function SignOut({ everywhere }: { everywhere?: boolean }) {
  const t = useT();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  return <span><button type="button" className="btn btn-line" onClick={async () => { try { await api("POST", "/api/auth/sign-out", { everywhere: !!everywhere }); router.push("/"); router.refresh(); } catch (e) { setErr(explain(e, t)); } }}>{everywhere ? t("Sign out on all devices", "सभी डिवाइस से साइन आउट") : t("Sign out", "साइन आउट")}</button>{err && <span role="alert" className="ml-3 text-pencil">{err}</span>}</span>;
}
type Confirm = "google-done" | "google" | "code";
export function Settings({ user, confirm, google }: { user: { name: string; email: string; ui: "en" | "hi"; feedback: "en" | "hi" }; confirm: Confirm; google: boolean }) {
  const t = useT();
  const router = useRouter();
  const [f, setF] = useState({ name: user.name, ui_locale: user.ui, feedback_locale: user.feedback });
  const [msg, setMsg] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [del, setDel] = useState<null | "ask" | "code">(confirm === "google-done" ? "ask" : null);
  const [code, setCode] = useState("");
  const [local, setLocal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [derr, setDerr] = useState<string | null>(null);
  const dropping = async (fn: () => Promise<void>) => { setBusy(true); setDerr(null); try { await fn(); } catch (e) { setDerr(explain(e, t)); } setBusy(false); };
  return (
    <div className="grid max-w-2xl gap-10">
      <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); try { await api("PATCH", "/api/me", f); setMsg({ tone: "ok", text: t("Saved.", "सहेजा गया।") }); router.refresh(); } catch (x) { setMsg({ tone: "error", text: explain(x, t) }); } }}>
        <h2 className="text-xl">{t("Profile", "प्रोफ़ाइल")}</h2>
        <p className="text-soft">{user.email}</p>
        <Field label={t("Name", "नाम")}>{(p) => <input {...p} className="field" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("Screen language", "स्क्रीन की भाषा")}>{(p) => <select {...p} className="field" value={f.ui_locale} onChange={(e) => setF({ ...f, ui_locale: e.target.value as "en" })}><option value="en">English</option><option value="hi">हिन्दी</option></select>}</Field>
          <Field label={t("Language for comments", "टिप्पणी की भाषा")}>{(p) => <select {...p} className="field" value={f.feedback_locale} onChange={(e) => setF({ ...f, feedback_locale: e.target.value as "en" })}><option value="en">English</option><option value="hi">हिन्दी</option></select>}</Field></div>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <button className="btn btn-primary justify-self-start">{t("Save", "सहेजें")}</button>
      </form>
      <section className="grid gap-3"><h2 className="text-xl">{t("Devices", "डिवाइस")}</h2><div className="flex flex-wrap gap-3"><SignOut /><SignOut everywhere /></div></section>
      <section className="grid gap-3"><h2 className="text-xl">{t("Your data", "आपका डेटा")}</h2><p className="text-soft">{t("A JSON file with your own classes, schemes, marks, approvals and the change log. School records are not included. Page photos are listed, not included.", "आपकी अपनी कक्षाओं, योजनाओं, अंकों, स्वीकृतियों और बदलावों की JSON फ़ाइल। स्कूल के रिकॉर्ड इसमें नहीं हैं। पन्नों की फ़ोटो की केवल सूची होती है।")}</p><a className="btn btn-line justify-self-start" href="/api/me/export">{t("Download my data", "मेरा डेटा डाउनलोड करें")}</a></section>
      <section className="grid gap-3"><h2 className="text-xl">{t("Delete account", "खाता हटाएँ")}</h2><p className="text-soft">{t("Removes your account and your own classes, exams, page photos and marks. Papers in a school stay with the school. If you need these records, export them first.", "आपका खाता और आपकी अपनी कक्षाएँ, परीक्षाएँ, फ़ोटो और अंक हट जाएँगे। स्कूल की कॉपियाँ स्कूल के पास रहेंगी। ये रिकॉर्ड चाहिए तो पहले डाउनलोड करें।")}</p><button type="button" className="btn btn-danger justify-self-start" onClick={() => setDel("ask")}>{t("Delete account", "खाता हटाएँ")}</button></section>
      <Dialog open={!!del} onClose={() => { setDel(null); setCode(""); setDerr(null); }} title={t("Delete your account?", "अपना खाता हटाएँ?")}>
        {del === "ask" && confirm === "google-done" ? <><p className="[overflow-wrap:anywhere]">{t(`This deletes the account ${user.email} with its classes, photos and marks. It can’t be undone.`, `इससे ${user.email} का खाता, उसकी कक्षाएँ, फ़ोटो और अंक हट जाएँगे। इसे वापस नहीं लाया जा सकता।`)}</p>{derr && <Notice tone="error">{derr}</Notice>}<button type="button" className="btn btn-danger" disabled={busy} onClick={() => dropping(async () => { await api("DELETE", "/api/me", {}); router.push("/"); router.refresh(); })}>{busy && <Spinner />}{t("Delete for good", "हमेशा के लिए हटाएँ")}</button></>
          : del === "ask" && confirm === "google" ? <><p>{t("This can’t be undone. Sign in with Google once more to show it is you. Nothing is deleted yet.", "इसे वापस नहीं लाया जा सकता। यह आप ही हैं, यह दिखाने के लिए Google से एक बार फिर साइन इन करें। अभी कुछ नहीं हटेगा।")}</p>{google && <GoogleButton next="/app/settings?delete=1">{t("Confirm with Google", "Google से पुष्टि करें")}</GoogleButton>}</>
          : del === "ask" ? <><p>{t("This can’t be undone. We will send a code to your email to make sure it is you.", "इसे वापस नहीं लाया जा सकता। यह आप ही हैं, यह जाँचने के लिए हम ईमेल पर कोड भेजेंगे।")}</p>{derr && <Notice tone="error">{derr}</Notice>}<button type="button" className="btn btn-danger" disabled={busy} onClick={() => dropping(async () => { setLocal((await api<{ local: boolean }>("POST", "/api/auth/code", { email: user.email })).local); setDel("code"); })}>{busy && <Spinner />}{t("Send code", "कोड भेजें")}</button></>
          : <>{local && <Notice>{t("The code is printed in the terminal where the app is running.", "कोड उस टर्मिनल में दिखेगा जहाँ ऐप चल रहा है।")}</Notice>}<Field label={t("6-digit code", "6 अंकों का कोड")} error={derr}>{(p) => <input {...p} className="field" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />}</Field><button type="button" className="btn btn-danger" disabled={busy || code.length !== 6} onClick={() => dropping(async () => { await api("DELETE", "/api/me", { code }); router.push("/"); router.refresh(); })}>{t("Delete for good", "हमेशा के लिए हटाएँ")}</button></>}
      </Dialog>
    </div>
  );
}
