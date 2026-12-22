"use client";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dialog, Field, Notice, Spinner } from "@/components/ui";
import { api, ApiError, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";
import type { T } from "@/lib/locale";
import { checkScheme, fmt, schemeMax, type Criterion, type Question, type Scheme, type SchemeIssue } from "@/lib/scheme";
import type { ClassRow, Exam } from "@/lib/service";
import { newId } from "@/lib/util";

const toUnits = (s: string, scale: number) => { const n = Number(s.replace(",", ".")) * scale; return s.trim() && Number.isInteger(n) && n > 0 && n <= 4000 ? n : null; };
const row = (cap: number, text = ""): Criterion => ({ id: newId(), text, cap, kind: "earn", needs: null });
const question = (n: number, max: number, text: string): Question => ({ id: newId(), label: `Q${n}`, text: "", max, group: null, key: null, answer: "", criteria: [row(max, text)] });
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
      <Field label={t("Class", "कक्षा")}>{(p) => <select {...p} className="field" value={f.class_id} onChange={(e) => set({ class_id: e.target.value, subject: classes.find((c) => c.id === e.target.value)!.subject })}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name} {c.section} ({t(`${c.students} pupils`, `${c.students} विद्यार्थी`)})</option>)}</select>}</Field>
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

export function issueText(i: SchemeIssue, t: T) {
  const w = i.where ? `${i.where}: ` : "";
  return w + ({
    no_questions: t("Add at least one question.", "कम से कम एक प्रश्न जोड़ें।"), no_label: t("A question has no number.", "एक प्रश्न का नंबर नहीं है।"),
    dup_label: t("Two questions have this number.", "दो प्रश्नों का नंबर एक है।"), dup_id: t("Internal duplicate. Remove and add this question again.", "यह प्रश्न दोहरा गया है। हटाकर फिर जोड़ें।"),
    no_criteria: t("Add a row that earns marks.", "अंक देने वाली एक पंक्ति जोड़ें।"), no_criterion_text: t("A row has no description.", "एक पंक्ति का विवरण ख़ाली है।"),
    criteria_sum: t(`Rows add up to ${i.a}, but the question carries ${i.b}.`, `पंक्तियों का जोड़ ${i.a} है, पर प्रश्न ${i.b} अंक का है।`),
    bad_group: t("Belongs to a choice that no longer exists.", "यह ऐसे विकल्प समूह में है जो अब नहीं है।"), group_small: t("Needs more questions than the number to answer.", "जितने करने हैं उससे ज़्यादा प्रश्न होने चाहिए।"),
    group_max: t("All questions in a choice must carry the same marks.", "विकल्प के सभी प्रश्न बराबर अंकों के होने चाहिए।"), bad_needs: t("A row depends on a later or missing row.", "एक पंक्ति बाद की या हटाई गई पंक्ति पर निर्भर है।"),
    total: t(`Questions add up to ${i.a}. The exam is out of ${i.b}.`, `प्रश्नों का जोड़ ${i.a} है। परीक्षा ${i.b} अंकों की है।`), rounding: t("Rounding to half marks needs half-mark steps.", "आधे अंक में पूर्णांकन के लिए ½ अंक का अंतर चुनें।"),
  })[i.code];
}

function UnitInput({ units, scale, label, onChange, className = "" }: { units: number; scale: number; label: string; onChange: (u: number) => void; className?: string }) {
  const [text, setText] = useState<string | null>(null);
  const bad = text !== null && toUnits(text, scale) === null;
  return <input className={`field w-20 text-center tabular-nums ${className}`} inputMode="decimal" aria-label={label} aria-invalid={bad || undefined} value={text ?? fmt(units, scale)}
    onChange={(e) => { setText(e.target.value); const u = toUnits(e.target.value, scale); if (u) onChange(u); }} onBlur={() => setText(null)} />;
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
  const [undo, setUndo] = useState<Scheme | null>(null);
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
  const setQ = (id: string, p: Partial<Question>) => put({ ...s, questions: s.questions.map((q) => (q.id === id ? { ...q, ...p } : q)) });
  const move = (i: number, by: number) => { const q = [...s.questions]; [q[i], q[i + by]] = [q[i + by], q[i]]; put({ ...s, questions: q }); };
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
        {undo && <Notice action={<button type="button" className="btn btn-quiet" onClick={() => { put(undo); setUndo(null); }}>{t("Undo", "वापस लाएँ")}</button>}>{t("Question removed.", "प्रश्न हटाया गया।")}</Notice>}

        {s.questions.map((q, i) => (
          <section key={q.id} aria-label={q.label} className="panel grid gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-3">
              <input className="field w-24 font-semibold" aria-label={t("Question number", "प्रश्न संख्या")} maxLength={12} value={q.label} onChange={(e) => setQ(q.id, { label: e.target.value })} />
              <label className="flex items-center gap-2"><UnitInput units={q.max} scale={s.scale} label={t(`Marks for ${q.label}`, `${q.label} के अंक`)} onChange={(max) => setQ(q.id, { max, criteria: q.criteria.length === 1 && q.criteria[0].kind === "earn" ? [{ ...q.criteria[0], cap: max }] : q.criteria })} />{t("marks", "अंक")}</label>
              <span className="ml-auto flex">
                <button type="button" className="grid size-11 place-items-center rounded-ctl hover:bg-sage disabled:opacity-40" disabled={!i} aria-label={t(`Move ${q.label} up`, `${q.label} ऊपर`)} onClick={() => move(i, -1)}><ArrowUp size={18} aria-hidden /></button>
                <button type="button" className="grid size-11 place-items-center rounded-ctl hover:bg-sage disabled:opacity-40" disabled={i === s.questions.length - 1} aria-label={t(`Move ${q.label} down`, `${q.label} नीचे`)} onClick={() => move(i, 1)}><ArrowDown size={18} aria-hidden /></button>
                <button type="button" className="grid size-11 place-items-center rounded-ctl hover:bg-sage" aria-label={t(`Copy ${q.label}`, `${q.label} की नक़ल`)} onClick={() => { const map = new Map(q.criteria.map((c) => [c.id, newId()])); const c: Question = { ...q, id: newId(), label: `Q${s.questions.length + 1}`, criteria: q.criteria.map((x) => ({ ...x, id: map.get(x.id)!, needs: x.needs ? map.get(x.needs)! : null })) }; put({ ...s, questions: [...s.questions, c] }); }}><Copy size={18} aria-hidden /></button>
                <button type="button" className="grid size-11 place-items-center rounded-ctl hover:bg-sage" aria-label={t(`Remove ${q.label}`, `${q.label} हटाएँ`)} onClick={() => { setUndo(s); put({ ...s, questions: s.questions.filter((x) => x.id !== q.id) }); }}><Trash2 size={18} aria-hidden /></button>
              </span>
            </div>
            <textarea className="field" rows={1} maxLength={2000} aria-label={t("Question text", "प्रश्न")} placeholder={t("Question text (optional)", "प्रश्न (वैकल्पिक)")} value={q.text} onChange={(e) => setQ(q.id, { text: e.target.value })} />
            <div>
              <h3 className="font-sans text-base font-semibold">{t("What earns marks", "अंक किस पर मिलेंगे")}</h3>
              <ul className="mt-2 grid gap-2">
                {q.criteria.map((c, k) => {
                  const setC = (p: Partial<Criterion>) => setQ(q.id, { criteria: q.criteria.map((x) => (x.id === c.id ? { ...x, ...p } : x)) });
                  const earlier = q.criteria.slice(0, k).filter((x) => x.kind === "earn");
                  return <li key={c.id} className="flex flex-wrap items-center gap-2">
                    <input className="field min-w-0 flex-1 basis-48" maxLength={300} aria-label={t(`Row ${k + 1}`, `पंक्ति ${k + 1}`)} value={c.text} onChange={(e) => setC({ text: e.target.value })} />
                    {c.kind === "penalty" && <span aria-hidden className="font-semibold">−</span>}
                    <UnitInput units={c.cap} scale={s.scale} label={c.kind === "penalty" ? t("Most marks to deduct", "अधिकतम कटौती") : t("Marks for this row", "इस पंक्ति के अंक")} onChange={(cap) => setC({ cap })} />
                    <button type="button" className="grid size-11 place-items-center rounded-ctl hover:bg-sage" aria-label={t(`Remove row ${k + 1}`, `पंक्ति ${k + 1} हटाएँ`)} onClick={() => setQ(q.id, { criteria: q.criteria.filter((x) => x.id !== c.id).map((x) => (x.needs === c.id ? { ...x, needs: null } : x)) })}><Trash2 size={18} aria-hidden /></button>
                    {c.kind === "earn" && earlier.length > 0 && <label className="flex w-full flex-wrap items-center gap-2 text-[.95rem] text-soft">{t("Only if this row earned marks:", "केवल यदि इस पंक्ति पर अंक मिले हों:")}<select className="min-h-11 max-w-full rounded-lg border border-control bg-surface px-2" value={c.needs ?? ""} onChange={(e) => setC({ needs: e.target.value || null })}><option value="">{t("No condition", "कोई शर्त नहीं")}</option>{earlier.map((x) => <option key={x.id} value={x.id}>{x.text || "–"}</option>)}</select></label>}
                  </li>;
                })}
              </ul>
              <div className="mt-2 flex flex-wrap gap-1">
                <button type="button" className="btn btn-quiet" onClick={() => { const used = q.criteria.filter((c) => c.kind === "earn").reduce((n, c) => n + c.cap, 0); setQ(q.id, { criteria: [...q.criteria, row(Math.max(q.max - used, s.scale === 1 ? 1 : s.scale / 2) || 1)] }); }}><Plus size={18} aria-hidden />{t("Add step", "चरण जोड़ें")}</button>
                {q.max > s.scale && q.criteria.length === 1 && Number.isInteger(q.max / s.scale) && q.max / s.scale <= 10 && <button type="button" className="btn btn-quiet" onClick={() => setQ(q.id, { criteria: Array.from({ length: q.max / s.scale }, (_, n) => ({ ...row(s.scale, t(`Step ${n + 1}`, `चरण ${n + 1}`)) })) })}>{t(`Split into ${q.max / s.scale} steps of 1`, `1-1 अंक के ${q.max / s.scale} चरण बनाएँ`)}</button>}
                <button type="button" className="btn btn-quiet" onClick={() => setQ(q.id, { criteria: [...q.criteria, { ...row(s.scale === 1 ? 1 : s.scale / 2), kind: "penalty" }] })}>{t("Add deduction", "कटौती जोड़ें")}</button>
              </div>
            </div>
            <details><summary className="min-h-11 py-2 font-semibold text-action">{t("Model answer, MCQ key and choice", "आदर्श उत्तर, MCQ कुंजी और विकल्प")}{(q.key !== null || q.group || q.answer) && <span aria-hidden> •</span>}</summary>
              <div className="grid gap-4 pt-2 sm:grid-cols-2">
                <Field label={t("Model answer", "आदर्श उत्तर")}>{(p) => <textarea {...p} className="field" rows={2} maxLength={2000} value={q.answer} onChange={(e) => setQ(q.id, { answer: e.target.value })} />}</Field>
                <Field label={t("Correct option, for MCQs", "सही विकल्प, MCQ के लिए")} hint={t("Leave empty for written answers.", "लिखित उत्तर के लिए ख़ाली रखें।")}>{(p) => <input {...p} className="field w-32" maxLength={20} value={q.key ?? ""} onChange={(e) => setQ(q.id, { key: e.target.value.trim() ? e.target.value : null })} />}</Field>
                <Field label={t("Either/or choice", "‘अथवा’ विकल्प")}>{(p) => <select {...p} className="field" value={q.group ?? ""} onChange={(e) => {
                  if (e.target.value !== "+") return setQ(q.id, { group: e.target.value || null });
                  const g = { id: newId(), label: t(`Choice ${s.groups.length + 1}`, `विकल्प ${s.groups.length + 1}`), choose: 1, rule: "first" as const };
                  put({ ...s, groups: [...s.groups, g], questions: s.questions.map((x) => (x.id === q.id ? { ...x, group: g.id } : x)) });
                }}><option value="">{t("Everyone answers this", "सबको करना है")}</option>{s.groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}<option value="+">{t("New choice…", "नया विकल्प…")}</option></select>}</Field>
              </div></details>
          </section>
        ))}
        <button type="button" className="btn btn-line justify-self-start" disabled={s.questions.length >= 100} onClick={() => put({ ...s, questions: [...s.questions, question(s.questions.length + 1, s.scale, t("Correct answer", "सही उत्तर"))] })}><Plus size={18} aria-hidden />{t("Add question", "प्रश्न जोड़ें")}</button>

        {s.groups.length > 0 && <section aria-labelledby="ch"><h2 id="ch" className="text-xl">{t("Choices", "विकल्प")}</h2>
          {s.groups.map((g) => { const setG = (p: Partial<typeof g>) => put({ ...s, groups: s.groups.map((x) => (x.id === g.id ? { ...x, ...p } : x)) }); return (
            <div key={g.id} className="mt-3 flex flex-wrap items-end gap-3 border-t border-line pt-3">
              <Field label={t("Name", "नाम")}>{(p) => <input {...p} className="field w-36" maxLength={60} value={g.label} onChange={(e) => setG({ label: e.target.value })} />}</Field>
              <Field label={t("Answer how many", "कितने करने हैं")}>{(p) => <input {...p} type="number" min={1} max={20} className="field w-28" value={g.choose} onChange={(e) => { const n = e.target.valueAsNumber; if (n >= 1 && n <= 20) setG({ choose: Math.floor(n) }); }} />}</Field>
              <Field label={t("If a pupil answers more", "यदि ज़्यादा किए हों")}>{(p) => <select {...p} className="field" value={g.rule} onChange={(e) => setG({ rule: e.target.value as typeof g.rule })}><option value="first">{t("Count the first in paper order", "पेपर के क्रम में पहला गिनें")}</option><option value="best">{t("Count the best (tie: the earlier one)", "सबसे अच्छा गिनें (बराबर हो तो पहला)")}</option><option value="teacher">{t("I choose on each paper", "हर कॉपी पर शिक्षक चुनें")}</option></select>}</Field>
              <button type="button" className="btn btn-quiet" onClick={() => put({ ...s, groups: s.groups.filter((x) => x.id !== g.id), questions: s.questions.map((q) => (q.group === g.id ? { ...q, group: null } : q)) })}>{t("Remove choice", "विकल्प हटाएँ")}</button>
              <p className="w-full text-soft">{s.questions.filter((q) => q.group === g.id).map((q) => q.label).join(t(" or ", " या ")) || t("No questions yet", "अभी कोई प्रश्न नहीं")}</p>
            </div>); })}</section>}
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
