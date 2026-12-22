"use client";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Field, Notice } from "@/components/ui";
import { useT } from "@/lib/i18n";
import type { T } from "@/lib/locale";
import { fmt, type Criterion, type Question, type Scheme, type SchemeIssue } from "@/lib/scheme";
import { newId } from "@/lib/util";

export const toUnits = (s: string, scale: number) => { const n = Number(s.replace(",", ".")) * scale; return s.trim() && Number.isInteger(n) && n > 0 && n <= 4000 ? n : null; };
const row = (cap: number, text = ""): Criterion => ({ id: newId(), text, cap, kind: "earn", needs: null });
export const question = (n: number, max: number, text: string): Question => ({ id: newId(), label: `Q${n}`, text: "", max, group: null, key: null, answer: "", criteria: [row(max, text)] });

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

export function UnitInput({ units, scale, label, onChange, className = "" }: { units: number; scale: number; label: string; onChange: (u: number) => void; className?: string }) {
  const [text, setText] = useState<string | null>(null);
  const bad = text !== null && toUnits(text, scale) === null;
  return <input className={`field w-20 text-center tabular-nums ${className}`} inputMode="decimal" aria-label={label} aria-invalid={bad || undefined} value={text ?? fmt(units, scale)}
    onChange={(e) => { setText(e.target.value); const u = toUnits(e.target.value, scale); if (u) onChange(u); }} onBlur={() => setText(null)} />;
}

/** Edits questions, rows and choices. The owner keeps the scheme and decides when to save it. */
export function SchemeEditor({ s, put, note }: { s: Scheme; put: (s: Scheme) => void; note?: (q: Question) => React.ReactNode }) {
  const t = useT();
  const [undo, setUndo] = useState<Scheme | null>(null);
  const setQ = (id: string, p: Partial<Question>) => put({ ...s, questions: s.questions.map((q) => (q.id === id ? { ...q, ...p } : q)) });
  const move = (i: number, by: number) => { const q = [...s.questions]; [q[i], q[i + by]] = [q[i + by], q[i]]; put({ ...s, questions: q }); };
  return (
    <>
        {undo && <Notice action={<button type="button" className="btn btn-quiet" onClick={() => { put(undo); setUndo(null); }}>{t("Undo", "वापस लाएँ")}</button>}>{t("Question removed.", "प्रश्न हटाया गया।")}</Notice>}

      {s.questions.map((q, i) => (
        <section key={q.id} aria-label={q.label} className="panel grid gap-4 p-4 sm:p-5">
          {note?.(q)}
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
            <Field label={t("If a student answers more", "यदि ज़्यादा किए हों")}>{(p) => <select {...p} className="field" value={g.rule} onChange={(e) => setG({ rule: e.target.value as typeof g.rule })}><option value="first">{t("Count the first in paper order", "पेपर के क्रम में पहला गिनें")}</option><option value="best">{t("Count the best (tie: the earlier one)", "सबसे अच्छा गिनें (बराबर हो तो पहला)")}</option><option value="teacher">{t("I choose on each paper", "हर कॉपी पर शिक्षक चुनें")}</option></select>}</Field>
            <button type="button" className="btn btn-quiet" onClick={() => put({ ...s, groups: s.groups.filter((x) => x.id !== g.id), questions: s.questions.map((q) => (q.group === g.id ? { ...q, group: null } : q)) })}>{t("Remove choice", "विकल्प हटाएँ")}</button>
            <p className="w-full text-soft">{s.questions.filter((q) => q.group === g.id).map((q) => q.label).join(t(" or ", " या ")) || t("No questions yet", "अभी कोई प्रश्न नहीं")}</p>
          </div>); })}</section>}
    </>
  );
}
