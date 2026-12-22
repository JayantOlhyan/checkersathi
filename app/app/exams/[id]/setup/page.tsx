import { ExamSetup } from "@/components/app/exam-setup";
import { PageHead } from "@/components/ui";
import { getT, or404, requireUser } from "@/lib/server";
import { getExam } from "@/lib/service";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const u = await requireUser();
  const e = await or404(getExam(u.id, (await params).id));
  return <><PageHead title={t("Marking scheme", "अंक योजना")} sub={`${e.title}, ${e.class_name}`} back={{ href: `/app/exams/${e.id}`, label: e.title }} /><ExamSetup exam={e} /></>;
}
