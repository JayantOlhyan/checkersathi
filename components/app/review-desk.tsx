"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Viewer } from "./viewer";
import { Marks } from "@/components/marks";
import { Notice } from "@/components/ui";
import { api, ApiError, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";
import { emptyDecision, type Decision } from "@/lib/scoring";
import type { AttemptView, Evidence } from "@/lib/service";

type Entry = { d: Decision; note: string; ev: Evidence };
type Job = { qid: string; e: Entry };

export function ReviewDesk({ a, start, across }: { a: AttemptView; start: string; across: boolean }) {
  const t = useT();
  const router = useRouter();
  const qs = a.scheme.questions;
  const [at, setAt] = useState(start);
  const [all, setAll] = useState<Record<string, Entry>>(() => Object.fromEntries(qs.map((q) => [q.id, { d: a.decisions[q.id] ?? emptyDecision(), note: a.notes[q.id] ?? "", ev: a.evidence[q.id] ?? [] }])));
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [err, setErr] = useState<{ text: string; stale: boolean } | null>(null);
  const jobs = useRef(new Map<string, Job>());
  const running = useRef(false);
  const rev = useRef(a.revision);
  const heading = useRef<HTMLHeadingElement>(null);
  const q = qs.find((x) => x.id === at)!;
  const i = qs.indexOf(q);
  const e = all[at];

  /** Saves in order, newest value per question. A failed job stays queued until it goes through. */
  const pump = useCallback(async () => {
    if (running.current) return;
    running.current = true; setSave("saving");
    while (jobs.current.size) {
      const [key, job] = jobs.current.entries().next().value!;
      try {
        const r = await api<{ revision: number }>("PATCH", `/api/attempts/${a.id}/decisions/${encodeURIComponent(job.qid)}`, { revision: rev.current, decision: job.e.d, note: job.e.note, evidence: job.e.ev });
        rev.current = r.revision;
        if (jobs.current.get(key) === job) jobs.current.delete(key);
      } catch (x) {
        running.current = false; setSave("failed");
        setErr({ text: explain(x, t), stale: x instanceof ApiError && ["stale", "locked", "wrong_workspace", "no_workspace"].includes(x.code) });
        return false;
      }
    }
    running.current = false; setSave("saved"); setErr(null);
    return true;
  }, [a.id, t]);
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined);
  function put(qid: string, next: Entry, later = false) {
    setAll((m) => ({ ...m, [qid]: next }));
    jobs.current.set(qid, { qid, e: next });
    clearTimeout(typing.current);
    if (later) typing.current = setTimeout(pump, 600); else void pump();
  }
  useEffect(() => { const waiting = jobs.current; const h = (ev: BeforeUnloadEvent) => { if (waiting.size) ev.preventDefault(); }; addEventListener("beforeunload", h); return () => { removeEventListener("beforeunload", h); clearTimeout(typing.current); if (waiting.size) void pump(); }; }, [pump]);

  function show(id: string, focus = false) { setAt(id); window.history.replaceState(null, "", `/app/scripts/${a.id}/review/${id}${across ? "?by=question" : ""}`); if (focus) heading.current?.focus({ preventScroll: true }); }
  const settled = async () => { clearTimeout(typing.current); while (running.current) await new Promise((r) => setTimeout(r, 40)); return jobs.current.size ? pump() : true; };
  const decided = e.d.blank || q.criteria.every((c) => e.d.marks[c.id] !== undefined && e.d.marks[c.id] !== null);
  const after = a.queue.slice(a.queue.findIndex((x) => x.id === a.id) + 1)[0];

  async function confirm() {
    put(at, { ...e, d: { ...e.d, confirmed: true } });
    const open = [...qs.slice(i + 1), ...qs.slice(0, i)].find((x) => !all[x.id].d.confirmed);
    if (!across && open) return show(open.id, true);
    if (await settled()) { router.push(across && after ? `/app/scripts/${after.id}/review/${at}?by=question` : `/app/scripts/${a.id}`); router.refresh(); }
  }
  async function leave(to: string) { if (await settled()) { router.push(to); router.refresh(); } }

  return (
    <div className="grid gap-4">
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <div><button type="button" onClick={() => leave(`/app/scripts/${a.id}`)} className="min-h-11 font-semibold text-action hover:underline"><span aria-hidden>← </span>{t(`Roll ${a.roll}`, `रोल ${a.roll}`)}</button><span className="ml-3 text-soft">{a.exam.title}</span></div>
        <div className="flex items-center gap-4"><p role="status" className="text-soft">{{ idle: "", saving: t("Saving", "सहेज रहे हैं"), saved: t("Saved", "सहेजा गया"), failed: t("Not saved", "नहीं सहेजा गया") }[save]}</p></div>
      </header>
      {err && <Notice tone="error" action={err.stale ? <button type="button" className="btn btn-line" onClick={() => location.reload()}>{t("Reload", "रीलोड करें")}</button> : <button type="button" className="btn btn-line" onClick={() => pump()}>{t("Try again", "फिर कोशिश करें")}</button>}>{err.text}</Notice>}
      <nav aria-label={t("Questions", "प्रश्न")} className="flex gap-2 overflow-x-auto p-1">
        {qs.map((x) => { const d = all[x.id].d; return <button key={x.id} type="button" aria-current={x.id === at ? "true" : undefined} onClick={() => show(x.id)} className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold ${x.id === at ? "border-forest bg-forest text-white" : "border-control bg-surface"}`}>{x.label}{d.confirmed ? <Check size={16} aria-label={t("confirmed", "पक्का")} /> : <span role="img" aria-label={d.flag ? t("flagged", "चिह्नित") : t("pending", "लंबित")} className={`size-2.5 rounded-full ${d.flag ? "bg-pencil" : "bg-amber"}`} />}</button>; })}
      </nav>
      <div className="grid gap-4 md:landscape:grid-cols-2 lg:grid-cols-[55fr_45fr] lg:gap-8">
        <div className="sticky top-0 z-10 -mx-4 grid h-[42dvh] bg-canvas px-4 pt-2 sm:-mx-7 sm:px-7 md:landscape:mx-0 md:landscape:h-[calc(100dvh-1rem)] md:landscape:px-0 lg:top-6 lg:z-0 lg:mx-0 lg:h-[calc(100dvh-13rem)] lg:px-0 lg:pt-0"><Viewer pages={a.pages} boxes={e.ev} label={t("Answer sheet", "उत्तर पुस्तिका")} focusKey={at} onBoxes={(ev) => put(at, { ...e, ev })} /></div>
        <section aria-labelledby="rq" className="min-w-0">
          <h1 id="rq" ref={heading} tabIndex={-1} className="text-2xl outline-none [overflow-wrap:anywhere]">{q.label}{q.text && `. ${q.text}`}</h1>
          {q.answer && <p className="mt-1 whitespace-pre-line text-soft">{t("Model answer:", "आदर्श उत्तर:")} {q.answer}</p>}
          <div className="mt-2"><Marks key={at} q={q} scale={a.scheme.scale} group={a.scheme.groups.find((g) => g.id === q.group)} d={e.d} onChange={(d) => put(at, { ...e, d })} /></div>
          <label className="mt-4 grid gap-1.5 font-semibold">{t("Comment on this question (optional)", "इस प्रश्न पर टिप्पणी (वैकल्पिक)")}<textarea className="field font-normal" rows={2} maxLength={1000} value={e.note} onChange={(ev) => put(at, { ...e, note: ev.target.value }, true)} /></label>
          <div className="sticky bottom-0 z-10 -mx-4 mt-4 flex gap-3 border-t border-line bg-canvas px-4 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-3 lg:mx-0 lg:px-0">
            <button type="button" className="btn btn-line" disabled={!i} aria-label={t("Previous question", "पिछला प्रश्न")} onClick={() => show(qs[i - 1].id)}>←</button>
            {e.d.confirmed ? <button type="button" className="btn btn-lime flex-1" onClick={() => { const n = qs.find((x) => !all[x.id].d.confirmed); if (n && !across) show(n.id, true); else leave(across && after ? `/app/scripts/${after.id}/review/${at}?by=question` : `/app/scripts/${a.id}`); }}><Check size={20} aria-hidden />{t("Confirmed. Continue", "पक्का। आगे बढ़ें")}</button>
              : <button type="button" className="btn btn-primary flex-1" disabled={!decided || !!e.d.flag} onClick={confirm}>{t("Confirm question", "प्रश्न पक्का करें")}</button>}
            <button type="button" className="btn btn-line" disabled={i === qs.length - 1} aria-label={t("Next question", "अगला प्रश्न")} onClick={() => show(qs[i + 1].id)}>→</button>
          </div>
          {e.d.flag && <p className="mt-2 text-soft">{t("A flagged question stays pending. Clear the flag to confirm it, or ask for a rescan from the paper summary.", "चिह्नित प्रश्न लंबित रहता है। पक्का करने के लिए निशान हटाएँ, या कॉपी के सारांश से दोबारा स्कैन माँगें।")}</p>}
        </section>
      </div>
      <div className="flex flex-wrap gap-x-6 gap-y-1"><button type="button" className="link min-h-11" onClick={() => leave(`/app/scripts/${a.id}/review/${at}${across ? "" : "?by=question"}`)}>{across ? t("Mark pupil by pupil", "एक-एक विद्यार्थी जाँचें") : t("Mark this question for all", "यही प्रश्न सबका जाँचें")}</button><Link href={`/app/scripts/${a.id}/pages`} className="link inline-flex min-h-11 items-center">{t("Fix the pages", "पन्ने ठीक करें")}</Link></div>
    </div>
  );
}
