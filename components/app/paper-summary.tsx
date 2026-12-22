"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Viewer } from "@/components/app/viewer";
import { QuestionState } from "@/components/marks";
import { Dialog, Field, Notice, Spinner, StatusChip } from "@/components/ui";
import { api, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";
import { fmt } from "@/lib/scheme";
import { score } from "@/lib/scoring";
import type { AttemptView } from "@/lib/service";

export function PaperSummary({ a }: { a: AttemptView }) {
  const t = useT();
  const router = useRouter();
  const s = a.scheme;
  const [feedback, setFeedback] = useState(a.feedback);
  const [identity, setIdentity] = useState(false);
  const [ask, setAsk] = useState<null | "reopen" | "rescan" | "delete">(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const r = a.approval?.snapshot.result ?? score(s, a.decisions);
  const locked = a.status === "approved";
  const next = a.queue.find((x) => x.id !== a.id);

  async function run(fn: () => Promise<unknown>) { setBusy(true); setErr(null); try { await fn(); setAsk(null); setReason(""); setIdentity(false); router.refresh(); } catch (e) { setErr(explain(e, t)); setAsk(null); } setBusy(false); }
  const saveFeedback = async (rev: number) => (feedback.trim() === a.feedback ? rev : (await api<{ revision: number }>("PATCH", `/api/attempts/${a.id}`, { action: "feedback", revision: rev, feedback })).revision);
  const ready = a.status === "review" && r.total !== null;
  const marks = a.can.mark && a.status === "review";
  const firstOpen = r.unresolved[0]?.id ?? s.questions[0].id;

  return (
    <div className="grid gap-8 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
      <div className="grid content-start gap-5">
        {err && <Notice tone="error">{err}</Notice>}
        {a.status === "rescan" && <Notice tone="warn" action={a.can.mark && <Link className="btn btn-line" href={`/app/scripts/${a.id}/pages`}>{t("Scan again", "दोबारा स्कैन करें")}</Link>}>{t("Waiting for a rescan.", "दोबारा स्कैन बाकी है।")} {a.rescan_note}</Notice>}
        {a.status === "draft" && <Notice tone="warn" action={a.can.mark && <Link className="btn btn-line" href={`/app/scripts/${a.id}/pages`}>{t("Add pages", "पन्ने जोड़ें")}</Link>}>{t("The pages are not finished.", "पन्ने अधूरे हैं।")}</Notice>}
        <ul className="divide-y divide-line border-y border-line">
          {s.questions.map((q) => {
            const x = r.questions.find((y) => y.id === q.id)!;
            const inner = <><span className="w-16 shrink-0 font-semibold">{q.label}</span><span className="min-w-0 flex-1">{x.state === "excluded" ? t("Not counted, choice rule", "नहीं गिना, विकल्प नियम") : <QuestionState q={q} d={a.decisions[q.id]} />}</span><span className="tabular-nums font-semibold">{x.units === null ? "–" : x.state === "excluded" ? `(${fmt(x.units, s.scale)})` : fmt(x.units, s.scale)}/{fmt(q.max, s.scale)}</span></>;
            return <li key={q.id}>{marks ? <Link className="flex min-h-14 items-center gap-3 px-1 hover:bg-sage" href={`/app/scripts/${a.id}/review/${q.id}`}>{inner}<span aria-hidden>→</span></Link> : <div className="flex min-h-14 items-center gap-3 px-1">{inner}</div>}
              {a.notes[q.id] && <p className="pb-3 pl-20 text-soft">{a.notes[q.id]}</p>}</li>;
          })}
        </ul>
        <p className={`flex items-baseline justify-between rounded-ctl px-4 py-3 font-display text-2xl font-semibold ${r.total === null ? "bg-amber/40" : "bg-lime"}`}><span>{r.total === null ? t("So far", "अब तक") : t("Total", "कुल")}</span><span className="tabular-nums">{fmt(r.total ?? r.soFar, s.scale)} / {fmt(r.max, s.scale)}</span></p>
        {marks && r.total === null && <Link className="btn btn-primary" href={`/app/scripts/${a.id}/review/${firstOpen}`}>{t(`Continue marking (${new Set(r.unresolved.map((u) => u.id)).size} left)`, `जाँच जारी रखें (${new Set(r.unresolved.map((u) => u.id)).size} बाकी)`)}</Link>}
      </div>
      <div className="grid content-start gap-5">
        {!a.can.mark && a.pages.length > 0 && <div className="grid h-[70dvh]"><Viewer pages={a.pages} boxes={Object.values(a.evidence).flat()} label={t("Answer sheet", "उत्तर पुस्तिका")} focusKey={a.id} /></div>}
        <div className="flex items-center gap-3"><StatusChip status={a.status} />{a.approval && <span className="text-soft">{new Date(a.approval.approved_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</span>}</div>
        <Field label={t("Comment for the pupil (optional)", "विद्यार्थी के लिए टिप्पणी (वैकल्पिक)")}>{(p) => <textarea {...p} className="field" rows={3} maxLength={2000} readOnly={!marks} value={feedback} onChange={(e) => setFeedback(e.target.value)} />}</Field>
        {marks && feedback.trim() !== a.feedback && <button type="button" className="btn btn-line" disabled={busy} onClick={() => run(() => saveFeedback(a.revision))}>{t("Save comment", "टिप्पणी सहेजें")}</button>}
        {ready && !a.can.approve && <Notice>{a.can.byHod ? (a.can.mark ? t("Every question is marked. A head of department approves it.", "हर प्रश्न जँच गया है। विभागाध्यक्ष इसे स्वीकृत करेंगे।") : t("You marked this paper, or it is not in your department, so another head approves it.", "यह कॉपी आपने जाँची है या आपके विभाग की नहीं है, इसलिए दूसरे विभागाध्यक्ष इसे स्वीकृत करेंगे।")) : t("The class teacher approves this paper.", "यह कॉपी कक्षा के शिक्षक स्वीकृत करेंगे।")}</Notice>}
        {ready && a.can.approve && <>
          <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-action" checked={identity} onChange={(e) => setIdentity(e.target.checked)} /><span>{t(`These ${a.pages.length} pages belong to roll ${a.roll}${a.name ? `, ${a.name}` : ""}.`, `ये ${a.pages.length} पन्ने रोल ${a.roll}${a.name ? `, ${a.name}` : ""} के हैं।`)}</span></label>
          <button type="button" className="btn btn-primary" disabled={!identity || busy} onClick={() => run(async () => api("POST", `/api/attempts/${a.id}/approve`, { revision: await saveFeedback(a.revision), identity_confirmed: true }))}>{busy ? <Spinner /> : <Check size={20} aria-hidden />}{t("Approve paper", "कॉपी स्वीकृत करें")}</button></>}
        {locked && <>
          {next && a.can.mark ? <Link className="btn btn-primary" href={`/app/scripts/${next.id}`}>{t(`Next: mark roll ${next.roll}`, `अगला: रोल ${next.roll} जाँचें`)}</Link> : <Link className="btn btn-primary" href={`/app/exams/${a.exam.id}/register`}>{t("Open the register", "रजिस्टर खोलें")}</Link>}
          {a.can.approve && <button type="button" className="btn btn-line" onClick={() => setAsk("reopen")}>{t("Reopen paper", "कॉपी फिर खोलें")}</button>}</>}
        {!locked && a.can.mark && a.pages.length > 0 && <div className="flex flex-wrap gap-1 border-t border-line pt-3"><Link className="btn btn-quiet" href={`/app/scripts/${a.id}/pages`}>{t("Pages", "पन्ने")} ({a.pages.length})</Link>{a.status === "review" && <button type="button" className="btn btn-quiet" onClick={() => setAsk("rescan")}>{t("Ask for a rescan", "दोबारा स्कैन माँगें")}</button>}</div>}
        {a.can.remove && <button type="button" className="btn btn-quiet justify-self-start text-pencil" onClick={() => setAsk("delete")}>{t("Delete this paper", "यह कॉपी हटाएँ")}</button>}
      </div>
      <Dialog open={ask === "reopen"} onClose={() => setAsk(null)} title={t("Reopen this paper?", "यह कॉपी फिर खोलें?")}>
        <p>{t("It leaves the approved register until you approve it again. Files you already exported will be out of date.", "दोबारा स्वीकृत करने तक यह स्वीकृत रजिस्टर से हट जाएगी। पहले निकाली हुई फ़ाइलें पुरानी हो जाएँगी।")}</p>
        <Field label={t("Reason", "कारण")}>{(p) => <input {...p} className="field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        <button type="button" className="btn btn-primary" disabled={reason.trim().length < 3 || busy} onClick={() => run(() => api("POST", `/api/attempts/${a.id}/reopen`, { reason }))}>{t("Reopen", "फिर खोलें")}</button></Dialog>
      <Dialog open={ask === "rescan"} onClose={() => setAsk(null)} title={t("Ask for a rescan", "दोबारा स्कैन माँगें")}>
        <Field label={t("What is wrong?", "क्या समस्या है?")} hint={t("Example: page 2 is cut off at the bottom", "उदाहरण: पन्ना 2 नीचे से कटा है")}>{(p) => <input {...p} className="field" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run(() => api("PATCH", `/api/attempts/${a.id}`, { action: "rescan", revision: a.revision, note: reason }))}>{t("Save", "सहेजें")}</button></Dialog>
      <Dialog open={ask === "delete"} onClose={() => setAsk(null)} title={t(`Delete roll ${a.roll}’s paper?`, `रोल ${a.roll} की कॉपी हटाएँ?`)}>
        <p>{t("Its photos, marks and approval are removed for good. The roll goes back to not scanned.", "इसकी फ़ोटो, अंक और स्वीकृति हमेशा के लिए हट जाएँगी। रोल फिर ‘स्कैन बाकी’ हो जाएगा।")}</p>
        <div className="flex gap-3"><button type="button" className="btn btn-danger" disabled={busy} onClick={() => run(async () => { await api("DELETE", `/api/attempts/${a.id}`); router.push(`/app/exams/${a.exam.id}?tab=papers`); })}>{t("Delete for good", "हमेशा के लिए हटाएँ")}</button><button type="button" className="btn btn-quiet" onClick={() => setAsk(null)}>{t("Cancel", "रद्द करें")}</button></div></Dialog>
    </div>
  );
}
