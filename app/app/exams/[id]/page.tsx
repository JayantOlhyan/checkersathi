import Link from "next/link";
import { ExamActions } from "@/components/app/exam-actions";
import { Progress } from "@/components/app/progress";
import { RegisterTable } from "@/components/app/register";
import { PageHead } from "@/components/ui";
import { fmt } from "@/lib/scheme";
import { getT, or404, requireSpace } from "@/lib/server";
import { getExam, getRegister, type Status } from "@/lib/service";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; status?: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const { id } = await params;
  const sp = await searchParams;
  const e = await or404(getExam(u.p, id));
  const tabs = [["overview", t("Overview", "सारांश")], ["papers", t("Papers", "कॉपियाँ")], ["questions", t("Questions", "प्रश्न")], ...(e.can.edit ? [["settings", t("Settings", "सेटिंग")]] : [])] as [string, string][];
  const tab = tabs.some(([k]) => k === sp.tab) ? sp.tab : "overview";
  const s = e.published ?? e.scheme;
  const draftDiffers = e.published && JSON.stringify(e.published) !== JSON.stringify(e.scheme);
  const statuses: Status[] = ["unscanned", "draft", "review", "rescan", "approved", "absent", "exempt"];
  const filter = statuses.find((x) => x === sp.status);
  return <>
    <PageHead title={e.title} sub={[e.class_name, e.subject, t(`Set ${e.set_label}`, `सेट ${e.set_label}`), e.exam_date].filter(Boolean).join(" · ")} back={{ href: "/app/exams", label: t("Exams", "परीक्षाएँ") }}>
      {e.published_version ? <>{e.can.edit && <Link href={`/app/exams/${id}/scan`} className="btn btn-primary">{t("Scan papers", "कॉपियाँ स्कैन करें")}</Link>}<Link href={`/app/exams/${id}/register`} className="btn btn-line">{t("Register", "रजिस्टर")}</Link></>
        : e.can.edit && <Link href={`/app/exams/${id}/setup`} className="btn btn-primary">{t("Finish the scheme", "योजना पूरी करें")}</Link>}
    </PageHead>
    <nav aria-label={t("Exam sections", "परीक्षा के भाग")} className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map(([k, label]) => <Link key={k} href={`/app/exams/${id}?tab=${k}`} scroll={false} aria-current={tab === k ? "page" : undefined} className={`flex min-h-12 shrink-0 items-center border-b-[3px] px-4 font-semibold ${tab === k ? "border-forest" : "border-transparent text-soft hover:text-ink"}`}>{label}</Link>)}
    </nav>
    {tab === "overview" && (e.published_version
      ? <div className="max-w-2xl"><Progress c={e.counts} examId={id} />{e.counts.total === 0 && e.can.edit && <p className="mt-4 text-soft">{t("This class has no pupils yet. Add them, or type a roll number when you scan.", "इस कक्षा में अभी विद्यार्थी नहीं हैं। उन्हें जोड़ें, या स्कैन करते समय रोल नंबर लिखें।")} <Link className="link" href={`/app/classes/${e.class_id}`}>{t("Add pupils", "विद्यार्थी जोड़ें")}</Link></p>}</div>
      : <p className="max-w-xl text-soft">{t("Publish the marking scheme to start scanning.", "स्कैन शुरू करने के लिए अंक योजना प्रकाशित करें।")}</p>)}
    {tab === "papers" && <RegisterTable data={await getRegister(u.p, id)} filter={filter} compact scan={e.can.edit} />}
    {tab === "questions" && <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><p className="text-soft">{e.published_version ? t(`Published version ${e.published_version}`, `प्रकाशित संस्करण ${e.published_version}`) : t("Draft", "मसौदा")}{draftDiffers && t(". You have unpublished changes.", "। कुछ बदलाव अभी प्रकाशित नहीं हैं।")}</p>{e.can.edit && <Link href={`/app/exams/${id}/setup`} className="btn btn-line">{t("Edit scheme", "योजना बदलें")}</Link>}</div>
      <ul className="divide-y divide-line border-y border-line">{s.questions.map((q) => <li key={q.id} className="py-4"><p className="flex justify-between gap-4 font-semibold"><span className="[overflow-wrap:anywhere]">{q.label}{q.text && `. ${q.text}`}</span><span className="tabular-nums">{fmt(q.max, s.scale)}</span></p>
        <ul className="mt-1 text-soft">{q.criteria.map((c) => <li key={c.id} className="flex justify-between gap-4"><span className="[overflow-wrap:anywhere]">{c.text}</span><span className="tabular-nums">{c.kind === "penalty" && "−"}{fmt(c.cap, s.scale)}</span></li>)}</ul>
        {q.group && <p className="mt-1 text-[.95rem] text-soft">{t("Part of", "भाग:")} {s.groups.find((g) => g.id === q.group)?.label}</p>}</li>)}</ul></div>}
    {tab === "settings" && <ExamActions id={id} title={e.title} archived={!!e.archived_at} school={!e.can.private} />}
  </>;
}
