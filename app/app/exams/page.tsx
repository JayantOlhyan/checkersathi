import Link from "next/link";
import { ExamList } from "@/components/app/exam-list";
import { PageHead } from "@/components/ui";
import { getT, requireSpace } from "@/lib/server";
import { listClasses, listExams } from "@/lib/service";
export default async function Page({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const archived = (await searchParams).archived === "1";
  const [exams, classes] = await Promise.all([listExams(u.p, { archived }), listClasses(u.p)]);
  const create = u.space.kind === "private" || classes.some((c) => c.teach);
  return <>
    <PageHead title={archived ? t("Archived exams", "पुरानी परीक्षाएँ") : t("Exams", "परीक्षाएँ")}>{create && <Link href="/app/exams/new" className="btn btn-primary">{t("New exam", "नई परीक्षा")}</Link>}</PageHead>
    {exams.length ? <ExamList exams={exams} /> : <p className="text-soft">{archived ? t("Nothing is archived.", "कुछ भी संग्रहित नहीं है।") : t("No exams yet.", "अभी कोई परीक्षा नहीं है।")}</p>}
    <Link href={archived ? "/app/exams" : "/app/exams?archived=1"} className="link mt-6 inline-flex min-h-11 items-center">{archived ? t("Back to current exams", "चालू परीक्षाओं पर लौटें") : t("Archived exams", "पुरानी परीक्षाएँ")}</Link>
  </>;
}
