"use client";
import { Sparkles } from "lucide-react";
import { useT } from "@/lib/i18n";
import type { Issue, Reading, RowProblem, Suggestion } from "@/lib/ai/contracts";
import { fmt, type Question } from "@/lib/scheme";

export function useIssueText(): Record<Issue, string> {
  const t = useT();
  return {
    unreadable: t("Some of this can’t be read for certain.", "इसका कुछ हिस्सा पक्के तौर पर नहीं पढ़ा जा सका।"), cropped: t("Part of the answer looks cut off.", "उत्तर का कुछ हिस्सा कटा लगता है।"),
    missing_page: t("A page may be missing.", "शायद एक पन्ना नहीं है।"), mapping: t("It is not certain that every line belongs to this question.", "पक्का नहीं कि हर पंक्ति इसी प्रश्न की है।"),
    multiple_attempts: t("The student seems to have answered this more than once.", "लगता है विद्यार्थी ने इसे एक से ज़्यादा बार किया है।"), key_conflict: t("Your key may be wrong here. Check it.", "यहाँ आपकी कुंजी ग़लत हो सकती है। देख लें।"),
    unsupported_method: t("The student used a method your scheme does not cover.", "विद्यार्थी का तरीका आपकी योजना में नहीं है।"), injection: t("The page contains text addressed to the checker. It was ignored.", "पन्ने पर जाँचने वाले के लिए कुछ लिखा है। उसे नज़रअंदाज़ किया गया।"),
    transcript_conflict: t("The two readings of this answer do not agree.", "इस उत्तर को दो बार पढ़ने पर फ़र्क़ आया।"), blank: t("No answer was found.", "कोई उत्तर नहीं मिला।"), other: t("Something here needs your eye.", "यहाँ आपको ख़ुद देखना होगा।"),
  };
}

/** What the model thinks, next to the lines it relied on. Nothing here counts until the teacher uses it. */
export function SuggestionPanel({ q, s, scale, reading, used, onUse, onReject }: { q: Question; s: Suggestion; scale: number; reading: Reading; used: boolean; onUse: () => void; onReject: () => void }) {
  const t = useT();
  const issue = useIssueText();
  const why: Record<RowProblem, string> = {
    evidence: t("No line on the page was given for this mark, so it was dropped.", "इस अंक के लिए पन्ने की कोई पंक्ति नहीं बताई गई, इसलिए हटाया गया।"),
    unclear: t("It rests on writing that can’t be read for certain.", "यह ऐसी लिखावट पर टिका है जो पक्के तौर पर नहीं पढ़ी जा सकी।"),
    units: t("The suggested mark was not allowed by your scheme, so it was dropped.", "सुझाया गया अंक आपकी योजना में मान्य नहीं था, इसलिए हटाया गया।"),
    needs: t("An earlier row it depends on earned nothing.", "जिस पंक्ति पर यह निर्भर है उस पर अंक नहीं मिला।"),
  };
  const lines = new Map(reading.fragments.map((f) => [f.id, f]));
  const own = reading.fragments.filter((f) => f.questionId === q.id);
  const some = q.key !== null ? !!s.option : Object.values(s.rows).some((r) => r.units !== null);
  return (
    <section aria-label={t("Suggestion", "सुझाव")} className="rounded-panel border border-control bg-surface p-4">
      <h3 className="flex items-center gap-2 font-sans text-base font-semibold"><Sparkles size={18} aria-hidden />{t("Suggested by Gemini. You decide.", "Gemini का सुझाव। फ़ैसला आपका।")}</h3>
      {s.issues.map((i) => <p key={i} className="mt-2 rounded-lg bg-amber/40 px-3 py-1.5">{issue[i]}</p>)}
      {s.status === "rejected" && <p className="mt-2">{t("The answer for this question did not pass the checks, so no mark is suggested. Mark it yourself.", "इस प्रश्न का सुझाव जाँच में पास नहीं हुआ, इसलिए कोई अंक नहीं सुझाया गया। इसे ख़ुद जाँचें।")}</p>}
      {s.status === "blank" && <p className="mt-2">{t("If you agree, tap “Not attempted” below.", "सहमत हों तो नीचे ‘नहीं किया’ दबाएँ।")}</p>}
      {q.key !== null && s.option && <p className="mt-2">{t("The student chose", "विद्यार्थी ने चुना")} <strong>{s.option}</strong>. {t(`Your key says ${q.key}.`, `आपकी कुंजी में ${q.key} है।`)}</p>}
      {q.key === null && s.status !== "blank" && s.status !== "rejected" && <ul className="mt-2 divide-y divide-line">
        {q.criteria.map((c) => { const r = s.rows[c.id]; return (
          <li key={c.id} className="py-2.5">
            <p className="flex items-start justify-between gap-3"><span className="font-semibold [overflow-wrap:anywhere]">{c.text}</span>
              <span className={`shrink-0 rounded-full px-2.5 font-semibold tabular-nums ${r.units === null ? "bg-amber/60" : r.units ? "bg-lime" : "bg-[#eeeee2]"}`}>{r.units === null ? t("You decide", "आप तय करें") : `${c.kind === "penalty" && r.units ? "−" : ""}${fmt(r.units, scale)}/${fmt(c.cap, scale)}`}</span></p>
            {r.fragments.map((id) => { const f = lines.get(id)!; return <p key={id} className={`mt-1 border-l-4 border-amber pl-2 [overflow-wrap:anywhere] ${f.cancelled ? "line-through" : ""}`}>{f.text} <span className="text-[.9rem] text-soft">{t(`page ${f.pageId.slice(1)}`, `पन्ना ${f.pageId.slice(1)}`)}</span></p>; })}
            <p className="mt-1 text-soft [overflow-wrap:anywhere]">{r.dropped ? why[r.dropped] : r.reason}</p>
          </li>); })}
      </ul>}
      {s.nextStep && <p className="mt-2 border-t border-line pt-2"><strong>{t("Next step for the student:", "विद्यार्थी के लिए अगला कदम:")}</strong> {s.nextStep}</p>}
      {own.length > 0 && <details className="mt-1"><summary className="min-h-11 py-2 font-semibold text-action">{t("How the handwriting was read", "लिखावट कैसे पढ़ी गई")}</summary><ul className="grid gap-1">{own.map((f) => <li key={f.id} className={`[overflow-wrap:anywhere] ${f.cancelled ? "line-through" : ""}`}>{f.text}</li>)}</ul></details>}
      {some && !used && <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn btn-lime" onClick={onUse}>{t("Use draft", "सुझाव लें")}</button>
        <button type="button" className="btn btn-quiet" onClick={onReject}>{t("Reject", "न लें")}</button></div>}
      {used && <p className="mt-2 text-soft" role="status">{t("Copied below. Change anything you disagree with, then confirm.", "नीचे भर दिया है। जो ठीक न लगे बदलें, फिर पक्का करें।")}</p>}
    </section>
  );
}
