"use client";
import Link from "next/link";
import { StatusChip, useStatusText } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { fmt } from "@/lib/scheme";
import type { Register, RegisterRow, Status } from "@/lib/service";

export function RegisterTable({ data, filter, compact, scan }: { data: Register; filter?: Status; compact?: boolean; /** They may scan and mark here. Otherwise rows open the paper to read. */ scan: boolean }) {
  const t = useT();
  const text = useStatusText();
  const { scheme: s, exam } = data;
  const rows = data.rows.filter((r) => !filter || r.status === filter);
  const names = data.rows.some((r) => r.name);
  const href = (r: RegisterRow) => !scan ? (r.id && r.status !== "absent" && r.status !== "exempt" ? `/app/scripts/${r.id}` : null) : !r.id ? `/app/exams/${exam.id}/scan?roll=${encodeURIComponent(r.roll)}` : r.status === "draft" || r.status === "rescan" ? `/app/scripts/${r.id}/pages` : r.status === "absent" || r.status === "exempt" ? `/app/exams/${exam.id}/scan?roll=${encodeURIComponent(r.roll)}` : `/app/scripts/${r.id}`;
  return (
    <div>
      {compact && <div className="no-print mb-4 flex flex-wrap gap-2">{([undefined, "unscanned", "draft", "review", "rescan", "approved", "absent", "exempt"] as (Status | undefined)[]).filter((k) => !k || data.counts[k] || k === filter).map((k) => <Link key={k ?? "all"} scroll={false} href={`/app/exams/${exam.id}?tab=papers${k ? `&status=${k}` : ""}`} aria-current={filter === k ? "true" : undefined} className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold ${filter === k ? "border-forest bg-forest text-white" : "border-control"}`}>{k ? text(k) : t("All", "सभी")} {k ? data.counts[k] : data.counts.total}</Link>)}</div>}
      <div className={compact ? "" : "overflow-x-auto"} tabIndex={compact ? undefined : 0} role={compact ? undefined : "region"} aria-label={compact ? undefined : t("Marks register", "अंक रजिस्टर")}>
        <table className="w-full border-collapse text-left tabular-nums">
          <thead><tr className="border-b-2 border-ink">
            <th scope="col" className="sticky left-0 bg-canvas py-3 pr-3">{t("Roll", "रोल")}</th>{names && <th scope="col" className={`py-3 pr-4 ${compact ? "hidden sm:table-cell" : ""}`}>{t("Name", "नाम")}</th>}
            {!compact && s.questions.map((q) => <th key={q.id} scope="col" className="px-2 py-3 text-right">{q.label}<span className="block text-[.85rem] font-normal text-soft">/{fmt(q.max, s.scale)}</span></th>)}
            <th scope="col" className="px-1 py-3 text-right sm:px-3">{t("Total", "कुल")}</th>{!compact && <th scope="col" className="px-2 py-3 text-right">%</th>}<th scope="col" className="py-3 pl-2 sm:pl-3">{t("Status", "स्थिति")}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.roll} className="border-b border-line">
            <th scope="row" className="sticky left-0 bg-canvas py-1 pr-3">{href(r) ? <Link href={href(r)!} className="link inline-flex min-h-11 min-w-11 items-center">{r.roll}</Link> : <span className="inline-flex min-h-11 min-w-11 items-center">{r.roll}</span>}</th>{names && <td className={`max-w-56 truncate py-2 pr-4 ${compact ? "hidden sm:table-cell" : ""}`}>{r.name}</td>}
            {!compact && s.questions.map((q) => { const x = r.questions.find((y) => y.id === q.id); return <td key={q.id} className="px-2 py-2 text-right">{!x ? "–" : x.state === "excluded" ? <span title={t("Not counted", "नहीं गिना")}>({fmt(x.units!, s.scale)})</span> : x.state === "blank" ? (q.group ? t("n/a", "नहीं") : 0) : fmt(x.units!, s.scale)}</td>; })}
            <td className="px-1 py-2 text-right font-semibold sm:px-3">{r.total === null ? "–" : `${fmt(r.total, s.scale)}/${fmt(s.total, s.scale)}`}</td>{!compact && <td className="px-2 py-2 text-right">{r.total === null ? "–" : Math.round((r.total / s.total) * 1000) / 10}</td>}
            <td className="py-2 pl-2 sm:pl-3"><StatusChip status={r.status} /></td></tr>)}</tbody>
        </table>
      </div>
      {!rows.length && <p className="py-6 text-soft">{t("No papers here.", "यहाँ कोई कॉपी नहीं है।")}</p>}
    </div>
  );
}
export function RegisterSummary({ data }: { data: Register }) {
  const t = useT();
  const { counts: c, scheme: s } = data;
  const open = c.unscanned + c.draft + c.review + c.rescan;
  return <div className="mb-5 grid gap-1"><p><strong>{t(`${c.approved} of ${c.total} approved.`, `${c.total} में से ${c.approved} स्वीकृत।`)}</strong> {open > 0 && t(`Interim: ${open} still open.`, `अंतरिम: ${open} अभी बाकी।`)} {c.absent > 0 && t(`${c.absent} absent.`, `${c.absent} अनुपस्थित।`)} {c.exempt > 0 && t(`${c.exempt} exempt.`, `${c.exempt} को छूट।`)}</p>
    {data.average !== null && <p className="text-soft">{t(`Average ${fmt(Math.round(data.average * 100) / 100, s.scale)}/${fmt(s.total, s.scale)}, over the ${c.approved} approved only.`, `औसत ${fmt(Math.round(data.average * 100) / 100, s.scale)}/${fmt(s.total, s.scale)}, केवल ${c.approved} स्वीकृत कॉपियों पर।`)}</p>}</div>;
}
export function PrintButton() {
  const t = useT();
  return <button type="button" className="btn btn-primary" onClick={() => print()}>{t("Print or save as PDF", "प्रिंट करें या PDF बनाएँ")}</button>;
}
