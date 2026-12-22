import Link from "next/link";
import { redirect } from "next/navigation";
import { ExamList } from "@/components/app/exam-list";
import { PageHead } from "@/components/ui";
import { getT, requireUser } from "@/lib/server";
import { listExams } from "@/lib/service";
export default async function Page() {
  const t = await getT();
  const u = await requireUser();
  const exams = (await listExams(u.id)).filter((e) => e.published_version);
  if (exams.length === 1) redirect(`/app/exams/${exams[0].id}/scan`);
  return <><PageHead title={t("Which exam are you scanning?", "कौन-सी परीक्षा स्कैन करनी है?")}><Link href="/app/exams/new" className="btn btn-line">{t("New exam", "नई परीक्षा")}</Link></PageHead>
    {exams.length ? <ExamList exams={exams} to="/scan" /> : <p className="text-soft">{t("Publish a marking scheme first, then you can scan.", "पहले अंक योजना प्रकाशित करें, फिर स्कैन कर सकते हैं।")}</p>}</>;
}
