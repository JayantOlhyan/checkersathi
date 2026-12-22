"use client";
import { useT } from "@/lib/i18n";

type Tone = "ok" | "ask" | null;
export type SampleQ = "Q1" | "Q2" | "Q3" | "Q4A" | "Q4B";
export const LINES: Record<SampleQ, { head: string; rows: string[] }> = {
  Q1: { head: "Q1.  3x + 2x", rows: ["=  5x"] },
  Q2: { head: "Q2.  x − 4 = 9", rows: ["x = 9 + 4", "x = 13"] },
  Q3: { head: "Q3.  2x + 3 = 11", rows: ["2x = 11 − 3", "2x = 8", "x = 5"] },
  Q4A: { head: "Q4.  (A)  x² − 5x + 6", rows: ["=  x² − 2x − 3x + 6", "=  x(x − 2) − 3(x − 2)", "=  (x − 2)(x − 3)"] },
  Q4B: { head: "", rows: [] },
};

/** Synthetic answer by "Roll 07", typeset as real text so it can be read aloud, selected and zoomed. */
export function Sheet({ q, last = "5", tones = [], header, className = "", onTapLast, tapLabel }: {
  q: SampleQ[]; last?: "4" | "5"; tones?: Tone[]; header?: boolean; className?: string; onTapLast?: () => void; tapLabel?: string;
}) {
  const t = useT();
  return (
    <figure className={`sheet overflow-hidden py-[1.175em] ${className}`} lang="en" aria-label={t("Sample answer sheet, handwritten by roll 07", "नमूना उत्तर पुस्तिका, रोल 07")}>
      {header && <div className="row flex justify-between"><span>Roll No: 07</span><span>Class 8A</span></div>}
      {q.map((k) => (
        <div key={k} className="mb-[2.35em] last:mb-0">
          <div className="row">{LINES[k].head}</div>
          {LINES[k].rows.map((r, i) => {
            const isLast = k === "Q3" && i === 2;
            const tone = k === "Q3" ? tones[i] : null;
            const text = isLast ? `x = ${last}` : r;
            const cls = `mark-line px-[.4em] py-[.15em] ${tone === "ok" ? "mark-ok" : tone === "ask" ? "mark-ask" : ""}`;
            return (
              <div key={i} className="row">
                <span className="inline-block w-[2.2em]" aria-hidden />
                {isLast && onTapLast
                  ? <button type="button" onClick={onTapLast} aria-label={`${text}. ${tapLabel}`} className={cls}>{text}</button>
                  : <span className={cls}>{text}</span>}
              </div>
            );
          })}
        </div>
      ))}
    </figure>
  );
}
