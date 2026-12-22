"use client";
import { Check, CheckCheck, Flag, Minus, Plus, SquareSlash } from "lucide-react";
import { useT } from "@/lib/i18n";
import { fmt, type Group, type Question } from "@/lib/scheme";
import { emptyDecision, mcqMarks, questionUnits, type Decision } from "@/lib/scoring";

export function useFlagText() {
  const t = useT();
  return {
    unreadable: t("Can’t read it", "पढ़ा नहीं जा रहा"), cropped: t("Part is cut off", "कुछ हिस्सा कटा है"), missing_page: t("A page is missing", "एक पन्ना नहीं है"),
    key_conflict: t("The key looks wrong", "उत्तर कुंजी ग़लत लगती है"), other: t("Something else", "कुछ और"),
  };
}
export function QuestionState({ q, d }: { q: Question; d: Decision | undefined }) {
  const t = useT();
  if (d?.flag) return <span className="font-semibold">{t("Flagged", "चिह्नित")}</span>;
  if (!d?.confirmed) return <span className="font-semibold">{t("Pending", "लंबित")}</span>;
  if (d.blank) return <span>{t("Not attempted", "नहीं किया")}</span>;
  const u = questionUnits(q, d)!;
  return <span>{u === q.max ? t("Full", "पूरे") : u === 0 ? t("No marks", "शून्य") : t("Partial", "आंशिक")}</span>;
}

/** The rows of one question. Pure: it reports every change and never saves anything itself. */
export function Marks({ q, scale, group, d = emptyDecision(), onChange, disabled }: {
  q: Question; scale: number; group?: Group; d?: Decision; onChange: (d: Decision) => void; disabled?: boolean;
}) {
  const t = useT();
  const flags = useFlagText();
  const edit = (p: Partial<Decision>) => onChange({ ...d, confirmed: false, ...p });
  const setMark = (cid: string, v: number | null) => {
    const marks = { ...d.marks, [cid]: v };
    // A row that depends on this one cannot keep marks once this one is zero.
    if (v === 0) for (const c of q.criteria) if (c.needs && marks[c.needs] === 0 && marks[c.id]) marks[c.id] = 0;
    edit({ marks, blank: false });
  };
  const units = questionUnits(q, d);
  const known = q.criteria.reduce((n, c) => n + (d.marks[c.id] ?? 0) * (c.kind === "earn" ? 1 : -1), 0);
  const left = d.blank ? 0 : q.criteria.filter((c) => d.marks[c.id] === undefined || d.marks[c.id] === null).length;

  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className="sr-only">{q.label}</legend>
      {q.key !== null && (
        <div className="mb-3 flex flex-wrap items-end gap-3 rounded-ctl bg-sage p-4">
          <label className="grid gap-1 font-semibold">{t("Option the student chose", "विद्यार्थी ने चुना")}
            <input className="field w-32" value={d.option ?? ""} maxLength={20} onChange={(e) => edit({ option: e.target.value || null, marks: {}, blank: false })} /></label>
          <button type="button" className="btn btn-lime" disabled={!d.option} onClick={() => edit({ marks: mcqMarks(q, d.option!), blank: false })}>{t("Compare with key", "कुंजी से मिलाएँ")} ({q.key})</button>
        </div>
      )}
      <ul className="divide-y divide-line">
        {q.criteria.map((c) => {
          const v = d.marks[c.id];
          const blocked = !!c.needs && d.marks[c.needs] === 0;
          const sign = c.kind === "penalty" ? "−" : "";
          const few = c.cap <= 4;
          return (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <div className="min-w-0 flex-1 basis-44">
                <p className="font-semibold [overflow-wrap:anywhere]">{c.text}</p>
                {c.kind === "penalty" && <p className="text-[.95rem] text-soft">{t("Deduction", "कटौती")}</p>}
                {blocked && <p className="text-[.95rem] text-soft">{t("Needs an earlier row to earn marks first", "पहले वाली पंक्ति पर अंक ज़रूरी हैं")}</p>}
              </div>
              {few ? (
                <div role="group" aria-label={c.text} className="flex rounded-ctl border border-control bg-surface">
                  {Array.from({ length: c.cap + 1 }, (_, n) => (
                    <button key={n} type="button" aria-pressed={v === n} disabled={blocked && n > 0} onClick={() => setMark(c.id, v === n ? null : n)}
                      className={`min-h-12 min-w-12 px-2 font-semibold tabular-nums transition-colors first:rounded-l-[13px] last:rounded-r-[13px] disabled:text-soft/60 ${v === n ? (n === 0 && c.kind === "earn" ? "bg-amber" : "bg-lime") : "hover:bg-sage"}`}>{n ? sign : ""}{fmt(n, scale)}</button>
                  ))}
                </div>
              ) : (
                <div role="group" aria-label={c.text} className="flex items-center rounded-ctl border border-control bg-surface">
                  <button type="button" className="grid size-12 place-items-center" aria-label={t("Less", "कम करें")} disabled={!v} onClick={() => setMark(c.id, v! - 1)}><Minus size={18} aria-hidden /></button>
                  <button type="button" className="min-h-12 min-w-20 text-center font-semibold tabular-nums" onClick={() => setMark(c.id, v === undefined || v === null ? 0 : v === 0 ? (blocked ? 0 : c.cap) : 0)} aria-live="polite">{v === undefined || v === null ? "–" : `${v ? sign : ""}${fmt(v, scale)}`} / {fmt(c.cap, scale)}</button>
                  <button type="button" className="grid size-12 place-items-center" aria-label={t("More", "बढ़ाएँ")} disabled={blocked || v === c.cap} onClick={() => setMark(c.id, (v ?? 0) + 1)}><Plus size={18} aria-hidden /></button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="flex items-baseline justify-between gap-3 border-t-2 border-ink pt-3 text-lg font-semibold" aria-live="polite">
        <span>{d.blank ? t("Not attempted", "नहीं किया") : left ? t(`${fmt(Math.max(0, known), scale)} given, ${left} pending`, `${fmt(Math.max(0, known), scale)} दिए, ${left} बाकी`) : t("Marks", "अंक")}</span>
        <span className="tabular-nums">{units === null ? "–" : fmt(units, scale)} / {fmt(q.max, scale)}</span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-quiet" onClick={() => edit({ marks: Object.fromEntries(q.criteria.map((c) => [c.id, c.kind === "earn" ? c.cap : 0])), blank: false, flag: null })}><CheckCheck size={18} aria-hidden />{t("Full marks", "पूरे अंक")}</button>
        <button type="button" className="btn btn-quiet" aria-pressed={d.blank} onClick={() => edit(d.blank ? { blank: false } : { marks: {}, blank: true, option: null, counts: null, flag: null })}>{d.blank ? <Check size={18} aria-hidden /> : <SquareSlash size={18} aria-hidden />}{t("Not attempted", "नहीं किया")}</button>
        <label className="btn btn-quiet relative has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-action"><Flag size={18} aria-hidden />
          <span>{d.flag ? flags[d.flag] : t("Flag a problem", "समस्या बताएँ")}</span>
          <select aria-label={t("Flag a problem", "समस्या बताएँ")} className="absolute inset-0 opacity-0" value={d.flag ?? ""} onChange={(e) => edit({ flag: (e.target.value || null) as Decision["flag"] })}>
            <option value="">{t("No problem", "कोई समस्या नहीं")}</option>
            {Object.entries(flags).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
      </div>
      {group?.rule === "teacher" && !d.blank && (
        <label className="mt-3 flex min-h-12 items-center gap-3 rounded-ctl bg-sage px-4">
          <input type="checkbox" className="size-5 accent-action" checked={d.counts === true} onChange={(e) => edit({ counts: e.target.checked })} />
          {t(`Count this answer in ${group.label || "this choice"} (${group.choose} allowed)`, `${group.label || "इस विकल्प"} में यह उत्तर गिनें (${group.choose} मान्य)`)}
        </label>
      )}
    </fieldset>
  );
}
