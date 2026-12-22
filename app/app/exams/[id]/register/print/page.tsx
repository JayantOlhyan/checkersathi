import { PrintButton, RegisterSummary } from "@/components/app/register";
import { PageHead } from "@/components/ui";
import { fmt } from "@/lib/scheme";
import { getT, or404, requireUser } from "@/lib/server";
import { getRegister } from "@/lib/service";
/** The browser makes the PDF, so Hindi conjuncts are shaped correctly. */
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const u = await requireUser();
  const { id } = await params;
  const data = await or404(getRegister(u.id, id));
  const s = data.scheme;
  const rows = data.rows.filter((r) => r.status === "approved");
  const names = rows.some((r) => r.name);
  const td = "border border-control px-2 py-1";
  return <>
    <div className="no-print"><PageHead title={t("Print register", "रजिस्टर प्रिंट करें")} back={{ href: `/app/exams/${id}/register`, label: t("Register", "रजिस्टर") }}><PrintButton /></PageHead></div>
    <h2 className="text-2xl">{data.exam.title}</h2><p className="mb-3">{[data.exam.class_name, data.exam.subject, t(`Set ${data.exam.set_label}`, `सेट ${data.exam.set_label}`), data.exam.exam_date].filter(Boolean).join(" · ")}</p>
    <RegisterSummary data={data} />
    <div className="overflow-x-auto print:overflow-visible"><table className="w-full border-collapse text-left tabular-nums">
      <thead><tr><th className={td}>{t("Roll", "रोल")}</th>{names && <th className={td}>{t("Name", "नाम")}</th>}{s.questions.map((q) => <th key={q.id} className={`${td} text-right`}>{q.label} /{fmt(q.max, s.scale)}</th>)}<th className={`${td} text-right`}>{t("Total", "कुल")} /{fmt(s.total, s.scale)}</th></tr></thead>
      <tbody>{rows.map((r) => <tr key={r.roll}><th scope="row" className={td}>{r.roll}</th>{names && <td className={td}>{r.name}</td>}{s.questions.map((q) => { const x = r.questions.find((y) => y.id === q.id)!; return <td key={q.id} className={`${td} text-right`}>{x.state === "excluded" ? `(${fmt(x.units!, s.scale)})` : x.state === "blank" ? "–" : fmt(x.units!, s.scale)}</td>; })}<td className={`${td} text-right font-semibold`}>{fmt(r.total!, s.scale)}</td></tr>)}</tbody></table></div>
    <p className="mt-3 text-[.95rem]">{t("– means not attempted. Marks in brackets were not counted because of a choice rule.", "– का अर्थ है नहीं किया। कोष्ठक वाले अंक विकल्प के नियम के कारण नहीं गिने गए।")}</p>
    <p className="mt-12 flex justify-between gap-8"><span className="flex-1 border-t border-ink pt-1">{t("Checked by", "जाँचकर्ता")}</span><span className="flex-1 border-t border-ink pt-1">{t("Date", "तारीख़")}</span></p>
  </>;
}
