import Link from "next/link";
import { redirect } from "next/navigation";
import { ExamList } from "@/components/app/exam-list";
import { PageHead } from "@/components/ui";
import { getT, requireSpace } from "@/lib/server";
import { listExams } from "@/lib/service";
export default async function Page() {
  const t = await getT();
  const u = await requireSpace();
  const exams = (await listExams(u.p)).filter((e) => e.teach && e.published_version);
  if (exams.length === 1) redirect(`/app/exams/${exams[0].id}/scan`);
  return <><PageHead title={t("Which exam are you scanning?", "कौन-सी परीक्षा स्कैन करनी है?")}>{u.space.kind === "private" && <Link href="/app/exams/new" className="btn btn-line">{t("New exam", "नई परीक्षा")}</Link>}</PageHead>
    {exams.length ? <ExamList exams={exams} to="/scan" /> : <p className="text-soft">{u.space.kind === "school" ? t("There is no exam here that you can scan. You need a class of your own with a published scheme.", "यहाँ आपके स्कैन करने लायक कोई परीक्षा नहीं है। इसके लिए आपकी अपनी कक्षा और प्रकाशित अंक योजना चाहिए।") : t("Publish a marking scheme first, then you can scan.", "पहले अंक योजना प्रकाशित करें, फिर स्कैन कर सकते हैं।")}</p>}</>;
}
