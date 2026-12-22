"use client";
import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n";
import type { ExamSummary } from "@/lib/service";
export function ExamList({ exams, to = "" }: { exams: ExamSummary[]; to?: string }) {
  const t = useT();
  const [s, setS] = useState("");
  const hit = exams.filter((e) => `${e.title} ${e.class_name} ${e.subject} ${e.exam_date ?? ""}`.toLowerCase().includes(s.trim().toLowerCase()));
  return (
    <div className="grid gap-4">
      {exams.length > 4 && <label className="relative block max-w-md"><span className="sr-only">{t("Search exams", "परीक्षा खोजें")}</span><Search size={20} aria-hidden className="absolute left-3.5 top-3.5 text-soft" /><input type="search" className="field pl-11" placeholder={t("Title, class, subject or date", "नाम, कक्षा, विषय या तारीख़")} value={s} onChange={(e) => setS(e.target.value)} /></label>}
      <ul className="divide-y divide-line border-y border-line">
        {hit.map((e) => <li key={e.id}><Link href={`/app/exams/${e.id}${to}`} className="flex min-h-16 items-center justify-between gap-4 py-3 hover:bg-sage">
          <span className="min-w-0"><strong className="block text-lg [overflow-wrap:anywhere]">{e.title}</strong><span className="text-soft">{[e.class_name, e.subject, t(`Set ${e.set_label}`, `सेट ${e.set_label}`), e.exam_date].filter(Boolean).join(" · ")}</span></span>
          <span className="shrink-0 text-right tabular-nums">{e.published_version ? <><strong>{e.counts.approved}/{e.counts.total}</strong><span className="block text-[.95rem] text-soft">{t("approved", "स्वीकृत")}</span></> : <span className="rounded-full bg-amber/60 px-3 py-1 font-semibold">{t("Draft", "मसौदा")}</span>}</span>
        </Link></li>)}
      </ul>
      {!hit.length && <p className="text-soft">{t("Nothing matches.", "कुछ नहीं मिला।")}</p>}
    </div>
  );
}
