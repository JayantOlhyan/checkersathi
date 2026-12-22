"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { issueText, question, SchemeEditor, toUnits, UnitInput } from "./scheme-editor";
import { Dialog, Field, Notice, Spinner } from "@/components/ui";
import { api, ApiError, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";
import { checkScheme, fmt, schemeMax, type Scheme } from "@/lib/scheme";
import type { ClassRow, Exam } from "@/lib/service";

const steps = (scale: number) => (scale === 1 ? "1" : scale === 2 ? "½" : "¼");

export function NewExam({ classes, preset, increment }: { classes: ClassRow[]; preset?: string; increment: 1 | 2 | 4 }) {
  const t = useT();
  const router = useRouter();
  const first = classes.find((c) => c.id === preset) ?? classes[0];
  const [f, setF] = useState({ class_id: first.id, title: "", subject: first.subject, set_label: "A", medium: "en", exam_date: "", total: "", list: "" });
  const [scale, setScale] = useState<1 | 2 | 4>(increment);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const parts = f.list.split(/[\s,;+]+/).filter(Boolean).map((s) => toUnits(s, scale));
  const sum = parts.reduce<number>((n, x) => n + (x ?? 0), 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const total = toUnits(f.total, scale);
    const bad: Record<string, string> = {};
    if (!f.title.trim()) bad.title = t("Give the exam a name.", "परीक्षा का नाम लिखें।");
    if (!total) bad.total = t(`Enter the maximum marks in steps of ${steps(scale)}.`, `पूर्णांक ${steps(scale)} के अंतर में लिखें।`);
    if (parts.includes(null)) bad.list = t(`Use numbers only, in steps of ${steps(scale)}. Example: 1, 2, 3, 4`, `केवल संख्याएँ लिखें, ${steps(scale)} के अंतर में। उदाहरण: 1, 2, 3, 4`);
    setErr(bad);
    if (Object.keys(bad).length) return;
    setBusy(true);
    const scheme: Scheme = { scale, total: total!, rounding: "none", groups: [], questions: parts.map((m, i) => question(i + 1, m!, t("Correct answer", "सही उत्तर"))) };
    try {
      const r = await api<{ id: string }>("POST", "/api/exams", { class_id: f.class_id, title: f.title, subject: f.subject, set_label: f.set_label || "A", medium: f.medium, exam_date: f.exam_date || null, scheme });
      router.push(`/app/exams/${r.id}/setup`);
    } catch (x) { setErr({ form: explain(x, t) }); setBusy(false); }
  }
  return (
    <form className="grid max-w-2xl gap-5" onSubmit={submit} noValidate>
      {err.form && <Notice tone="error">{err.form}</Notice>}
      <Field label={t("Class", "कक्षा")}>{(p) => <select {...p} className="field" value={f.class_id} onChange={(e) => set({ class_id: e.target.value, subject: classes.find((c) => c.id === e.target.value)!.subject })}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name} {c.section} ({t(`${c.students} students`, `${c.students} विद्यार्थी`)})</option>)}</select>}</Field>
      <Field label={t("Exam name", "परीक्षा का नाम")} error={err.title}>{(p) => <input {...p} className="field" maxLength={120} placeholder={t("Unit 3, Algebra", "इकाई 3, बीजगणित")} value={f.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("Subject", "विषय")}>{(p) => <input {...p} className="field" maxLength={60} value={f.subject} onChange={(e) => set({ subject: e.target.value })} />}</Field>
        <Field label={t("Date", "तारीख़")}>{(p) => <input {...p} className="field" type="date" value={f.exam_date} onChange={(e) => set({ exam_date: e.target.value })} />}</Field>
        <Field label={t("Maximum marks", "पूर्णांक")} error={err.total}>{(p) => <input {...p} className="field" inputMode="decimal" placeholder="10" value={f.total} onChange={(e) => set({ total: e.target.value })} />}</Field>
        <Field label={t("Smallest mark you give", "सबसे छोटा अंक")}>{(p) => <select {...p} className="field" value={scale} onChange={(e) => setScale(Number(e.target.value) as 1 | 2 | 4)}><option value={1}>1</option><option value={2}>½</option><option value={4}>¼</option></select>}</Field>
        <Field label={t("Paper set", "पेपर सेट")} hint={t("Make a separate exam for each set.", "हर सेट के लिए अलग परीक्षा बनाएँ।")}>{(p) => <input {...p} className="field" maxLength={10} value={f.set_label} onChange={(e) => set({ set_label: e.target.value })} />}</Field>
        <Field label={t("Answers are in", "उत्तर की भाषा")}>{(p) => <select {...p} className="field" value={f.medium} onChange={(e) => set({ medium: e.target.value })}><option value="en">English</option><option value="hi">हिन्दी</option><option value="mixed">{t("Both", "दोनों")}</option></select>}</Field>
      </div>
      <Field label={t("Marks for each question, in order", "हर प्रश्न के अंक, क्रम से")} error={err.list} hint={f.list && !parts.includes(null) ? t(`${parts.length} questions, ${fmt(sum, scale)} marks`, `${parts.length} प्रश्न, ${fmt(sum, scale)} अंक`) : t("Example: 1, 2, 3, 4. You can add step marks and either/or questions next.", "उदाहरण: 1, 2, 3, 4। चरणों के अंक और ‘अथवा’ प्रश्न अगले पन्ने पर जोड़ें।")}>{(p) => <input {...p} className="field" value={f.list} onChange={(e) => set({ list: e.target.value })} />}</Field>
      <button className="btn btn-primary justify-self-start" disabled={busy}>{busy && <Spinner />}{t("Continue to marking scheme", "अंक योजना पर जाएँ")}</button>
    </form>
  );
}

export function ExamSetup({ exam }: { exam: Exam }) {
  const t = useT();
  const router = useRouter();
  const [s, setS] = useState<Scheme>(exam.scheme);
  const [meta, setMeta] = useState({ title: exam.title, subject: exam.subject, set_label: exam.set_label, medium: exam.medium, exam_date: exam.exam_date });
  const [save, setSave] = useState<"saved" | "dirty" | "saving" | "failed">("saved");
  const [err, setErr] = useState<string | null>(null);
  const [affects, setAffects] = useState<{ papers: number; approved: number; questions: string[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const rev = useRef(exam.revision);
  const latest = useRef({ s, meta });
  const dirty = useRef(false);
  const running = useRef<Promise<void> | null>(null);
  useEffect(() => { latest.current = { s, meta }; }, [s, meta]);

  /** One save at a time. Anything typed during a save goes in the next one. */
  const flush = useCallback(async () => {
    while (running.current) await running.current;
    if (!dirty.current) return;
    running.current = (async () => {
      dirty.current = false; setSave("saving");
      const { s, meta } = latest.current;
      try {
        const r = await api<{ revision: number }>("PATCH", `/api/exams/${exam.id}`, { ...meta, title: meta.title.trim() || exam.title, set_label: meta.set_label.trim() || "A", scheme: s, revision: rev.current });
        rev.current = r.revision; setErr(null); setSave(dirty.current ? "dirty" : "saved");
      } catch (e) { dirty.current = true; setSave("failed"); setErr(explain(e, t)); throw e; } finally { running.current = null; }
    })();
    await running.current;
  }, [exam.id, exam.title, t]);
  useEffect(() => { if (save !== "dirty") return; const h = setTimeout(() => flush().catch(() => {}), 700); return () => clearTimeout(h); }, [s, meta, save, flush]);
  useEffect(() => { const h = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault(); }; addEventListener("beforeunload", h); return () => removeEventListener("beforeunload", h); }, []);
  const touch = () => { dirty.current = true; setSave("dirty"); };
  const put = (n: Scheme) => { setS(n); touch(); };
  const issues = checkScheme(s);

  async function publish(confirm = false) {
    setBusy(true); setErr(null);
    try { await flush(); await api("POST", `/api/exams/${exam.id}/publish`, { revision: rev.current, confirm }); router.push(`/app/exams/${exam.id}`); router.refresh(); return; }
    catch (e) { if (e instanceof ApiError && e.code === "affects_papers") setAffects(e.data as never); else setErr(explain(e, t)); }
    setBusy(false);
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem] lg:gap-12">
      <div className="grid min-w-0 content-start gap-5">
        <div className="flex flex-wrap items-end gap-4">
          <Field label={t("Maximum marks", "पूर्णांक")}>{() => <UnitInput units={s.total} scale={s.scale} label={t("Maximum marks", "पूर्णांक")} onChange={(total) => put({ ...s, total })} />}</Field>
          <Field label={t("Round the total", "कुल का पूर्णांकन")}>{(p) => <select {...p} className="field" value={s.rounding} onChange={(e) => put({ ...s, rounding: e.target.value as Scheme["rounding"] })}><option value="none">{t("Don’t round", "न करें")}</option>{s.scale > 1 && <option value="half">{t("To the nearest ½", "निकटतम ½ तक")}</option>}<option value="whole">{t("To a whole mark, half goes up", "पूरे अंक तक, आधा ऊपर")}</option></select>}</Field>
          <Field label={t("Exam name", "परीक्षा का नाम")}>{(p) => <input {...p} className="field" maxLength={120} value={meta.title} onChange={(e) => { setMeta({ ...meta, title: e.target.value }); touch(); }} />}</Field>
        </div>
        <SchemeEditor s={s} put={put} />
      </div>

      <aside className="lg:sticky lg:top-8 lg:self-start">
        <div className="panel grid gap-4 p-5">
          <p className="flex items-baseline justify-between font-display text-2xl font-semibold"><span>{t("Adds up to", "कुल जोड़")}</span><span className="tabular-nums">{fmt(schemeMax(s), s.scale)} / {fmt(s.total, s.scale)}</span></p>
          {issues.length ? <div><h2 className="font-sans text-base font-semibold">{t("Fix before publishing", "प्रकाशित करने से पहले ठीक करें")}</h2><ul className="mt-2 grid list-disc gap-1.5 pl-5">{issues.map((i, k) => <li key={k}>{issueText(i, t)}</li>)}</ul></div>
            : <p className="text-soft">{t("The scheme adds up. Publishing freezes this version, and every paper is marked against it.", "योजना का जोड़ सही है। प्रकाशित करने पर यह संस्करण पक्का हो जाएगा और हर कॉपी इसी से जाँची जाएगी।")}</p>}
          {err && <Notice tone="error">{err}</Notice>}
          <button type="button" className="btn btn-primary" disabled={busy || issues.length > 0} onClick={() => publish()}>{busy && <Spinner />}{exam.published_version ? t("Publish changes", "बदलाव प्रकाशित करें") : t("Publish scheme", "योजना प्रकाशित करें")}</button>
          <p className="text-[.95rem] text-soft" role="status">{{ saved: t("Draft saved", "मसौदा सहेजा गया"), dirty: t("Saving soon", "अभी सहेजा जाएगा"), saving: t("Saving", "सहेज रहे हैं"), failed: t("Draft not saved", "मसौदा नहीं सहेजा गया") }[save]}
            {save === "failed" && <button type="button" className="link ml-2 min-h-11" onClick={() => flush().catch(() => {})}>{t("Try again", "फिर कोशिश करें")}</button>}</p>
          <Link href={`/app/exams/${exam.id}`} className="link">{t("Back to exam", "परीक्षा पर लौटें")}</Link>
        </div>
      </aside>
      <Dialog open={!!affects} onClose={() => setAffects(null)} title={t("Papers are already marked with the old scheme", "पुरानी योजना से कॉपियाँ जाँची जा चुकी हैं")}>
        {affects && <><p>{t(`This changes ${affects.questions.join(", ") || "the total or choice rules"} on ${affects.papers} papers.`, `इससे ${affects.papers} कॉपियों में ${affects.questions.join(", ") || "कुल अंक या विकल्प के नियम"} बदलेंगे।`)}</p>
          <p>{t("Marks on the other questions stay. Changed questions go back to pending.", "बाक़ी प्रश्नों के अंक बने रहेंगे। बदले हुए प्रश्न फिर लंबित हो जाएँगे।")} {affects.approved > 0 && t(`${affects.approved} approved papers will need approval again.`, `${affects.approved} स्वीकृत कॉपियाँ दोबारा स्वीकृत करनी होंगी।`)}</p>
          <div className="flex flex-wrap gap-3"><button type="button" className="btn btn-primary" onClick={() => { setAffects(null); publish(true); }}>{t("Publish and update papers", "प्रकाशित करें और कॉपियाँ बदलें")}</button><button type="button" className="btn btn-quiet" onClick={() => setAffects(null)}>{t("Cancel", "रद्द करें")}</button></div></>}
      </Dialog>
    </div>
  );
}
