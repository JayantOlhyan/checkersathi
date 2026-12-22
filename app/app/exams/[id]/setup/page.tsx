import { redirect } from "next/navigation";
import { ExamSetup } from "@/components/app/exam-setup";
import { PageHead } from "@/components/ui";
import { getT, or404, requireSpace } from "@/lib/server";
import { getExam } from "@/lib/service";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const e = await or404(getExam(u.p, (await params).id));
  if (!e.can.edit) redirect(`/app/exams/${e.id}?tab=questions`);
  return <><PageHead title={t("Marking scheme", "अंक योजना")} sub={`${e.title}, ${e.class_name}`} back={{ href: `/app/exams/${e.id}`, label: e.title }} /><ExamSetup exam={e} /></>;
}
