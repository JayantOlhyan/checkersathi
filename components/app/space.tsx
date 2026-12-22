"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Notice, Spinner } from "@/components/ui";
import type { Space } from "@/lib/auth-core";
import { api, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";

const INVITE = "cs_join";
/** An invitation waits in this tab only, while its owner signs in. */
export const pendingInvite = () => sessionStorage.getItem(INVITE);
const useSpaceName = () => { const t = useT(); return (s: Space) => (s.kind === "private" ? t("My classes (private)", "मेरी कक्षाएँ (निजी)") : s.name); };
/** A full page load, so nothing from the previous workspace stays on screen. */
export const load = (to: string) => location.assign(to);
async function openSpace(id: string, to = "/app") { await api("POST", "/api/workspace", { id }); load(to); }

export function SpaceBar({ space, spaces }: { space: Space; spaces: Space[] }) {
  const t = useT();
  const name = useSpaceName();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [moved, setMoved] = useState(false);
  // The session is shared by every tab. A tab left on another workspace says so instead of mixing the two.
  useEffect(() => {
    const c = new BroadcastChannel("cs-workspace");
    c.onmessage = (e) => setMoved(e.data !== space.id);
    c.postMessage(space.id);
    return () => c.close();
  }, [space.id]);
  return <div className="mb-5">
    <p className="hidden font-semibold print:block">{name(space)}</p>
    <div className="no-print flex flex-wrap items-center gap-x-3 gap-y-1">
      <label className="flex min-w-0 max-w-full items-center gap-2"><span className="shrink-0 text-soft">{t("Working in", "अभी यहाँ")}</span>
        <select className="field min-w-0 !py-2 font-semibold" value={space.id} disabled={busy} onChange={async (e) => { setBusy(true); setErr(null); try { await openSpace(e.target.value); } catch (x) { setErr(explain(x, t)); setBusy(false); } }}>
          {spaces.map((s) => <option key={s.id} value={s.id}>{name(s)}</option>)}</select></label>{busy && <Spinner />}
    </div>
    {err && <Notice tone="error">{err}</Notice>}
    {moved && <div role="alertdialog" aria-modal="true" aria-label={t("Workspace changed", "कार्यक्षेत्र बदल गया")} className="no-print fixed inset-0 z-50 grid place-items-center bg-canvas/95 p-6"><div className="grid max-w-md gap-4">
      <p className="text-xl font-semibold">{t("You opened another workspace in a different tab.", "आपने दूसरे टैब में दूसरा कार्यक्षेत्र खोला है।")}</p>
      <p>{t(`This page belongs to ${name(space)}. Reload to continue in the one you opened, or come back here.`, `यह पन्ना ${name(space)} का है। नए वाले में काम करने के लिए रीलोड करें, या यहीं लौटें।`)}</p>
      <div className="flex flex-wrap gap-3"><button type="button" autoFocus className="btn btn-primary" onClick={() => load("/app")}>{t("Reload", "रीलोड करें")}</button>
        <button type="button" className="btn btn-line" onClick={() => openSpace(space.id, location.href).catch((x) => setErr(explain(x, t)))}>{t("Come back here", "यहीं लौटें")}</button></div></div></div>}
  </div>;
}
export function SpacePicker({ spaces }: { spaces: Space[] }) {
  const t = useT();
  const name = useSpaceName();
  const [err, setErr] = useState<string | null>(null);
  return <div className="grid gap-4">{err && <Notice tone="error">{err}</Notice>}
    <ul className="grid gap-3">{spaces.map((s) => <li key={s.id}><button type="button" className="btn btn-line w-full justify-between" onClick={() => openSpace(s.id).catch((x) => setErr(explain(x, t)))}>{name(s)}<span aria-hidden>→</span></button></li>)}</ul></div>;
}

export function useRoleName() {
  const t = useT();
  return (r: string) => ({ principal: t("Principal", "प्रधानाचार्य"), admin: t("School admin", "स्कूल एडमिन"), hod: t("Head of department", "विभागाध्यक्ष"), moderator: t("Moderator", "मॉडरेटर"), teacher: t("Teacher", "शिक्षक") })[r] ?? r;
}
export function Join({ email }: { email: string | null }) {
  const t = useT();
  const role = useRoleName();
  const router = useRouter();
  const [state, setState] = useState<{ name: string; role: string } | "none" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let on = true;
    // The secret sits after the #, which browsers never send to a server. It leaves the address bar at once.
    const h = location.hash.slice(1);
    if (h) { sessionStorage.setItem(INVITE, h); window.history.replaceState(null, "", "/join"); }
    const token = pendingInvite();
    (async () => {
      if (!token) { if (on) setState("none"); return; }
      if (!email) return;
      try { const r = await api<{ name: string; role: string }>("POST", "/api/school/accept", { token, look: true }); if (on) setState(r); } catch (e) { if (on) setErr(explain(e, t)); }
    })();
    return () => { on = false; };
  }, [email, t]);
  if (state === "none") return <Notice tone="warn">{t("This link is incomplete. Open the whole invitation link again, or ask the school for a new one.", "यह लिंक अधूरा है। पूरा आमंत्रण लिंक फिर खोलें, या स्कूल से नया माँगें।")}</Notice>;
  if (!email) return <div className="grid gap-4"><p>{t("Sign in with the email address the school invited. You come back here afterwards.", "जिस ईमेल पर स्कूल ने आमंत्रण दिया है, उसी से साइन इन करें। उसके बाद आप यहीं लौटेंगे।")}</p><button type="button" className="btn btn-primary justify-self-start" onClick={() => router.push("/sign-in?next=/join")}>{t("Sign in", "साइन इन करें")}</button></div>;
  return <div className="grid gap-4">
    <p className="text-soft [overflow-wrap:anywhere]">{t(`Signed in as ${email}`, `${email} से साइन इन हैं`)}</p>
    {err && <Notice tone="error">{err}</Notice>}
    {!state && !err && <Spinner />}
    {state && <><p className="text-xl font-semibold [overflow-wrap:anywhere]">{state.name}</p><p>{t(`You are invited as: ${role(state.role)}. The school sees your name and email. Your private classes stay private.`, `आपको इस भूमिका में बुलाया गया है: ${role(state.role)}। स्कूल को आपका नाम और ईमेल दिखेगा। आपकी निजी कक्षाएँ निजी ही रहेंगी।`)}</p>
      <button type="button" className="btn btn-primary justify-self-start" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { await api("POST", "/api/school/accept", { token: pendingInvite() }); sessionStorage.removeItem(INVITE); load("/app"); } catch (e) { setErr(explain(e, t)); setBusy(false); } }}>{busy && <Spinner />}{t("Join this school", "इस स्कूल से जुड़ें")}</button></>}
    <button type="button" className="btn btn-quiet justify-self-start" onClick={() => { sessionStorage.removeItem(INVITE); load("/app"); }}>{t("Not now", "अभी नहीं")}</button>
  </div>;
}
