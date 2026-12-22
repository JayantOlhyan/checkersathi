"use client";
import { useStatusText } from "@/components/ui";
import { useT } from "@/lib/i18n";
import type { Counts, Status } from "@/lib/service";
import Link from "next/link";
/** Each pupil is counted once. The parts add up to the class. */
export function Progress({ c, examId }: { c: Counts; examId: string }) {
  const t = useT();
  const text = useStatusText();
  const parts = (["approved", "review", "draft", "rescan", "unscanned", "absent", "exempt"] as Status[]).filter((s) => c[s] > 0);
  const look: Partial<Record<Status, string>> = { approved: "bg-forest", review: "bg-[#8fd46a]", draft: "bg-amber", rescan: "bg-[#e0a400]" };
  return (
    <div>
      <p className="font-semibold">{t(`${c.approved} of ${c.total} approved`, `${c.total} में से ${c.approved} स्वीकृत`)}</p>
      <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-line" aria-hidden>{parts.filter((s) => look[s]).map((s) => <span key={s} className={look[s]} style={{ width: `${(c[s] / c.total) * 100}%` }} />)}</div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1">{parts.map((s) => <li key={s}><Link href={`/app/exams/${examId}?tab=papers&status=${s}`} className="inline-flex min-h-11 items-center gap-1.5 hover:underline"><strong className="tabular-nums">{c[s]}</strong> {text(s).toLowerCase()}</Link></li>)}</ul>
    </div>
  );
}
