import { PaperSummary } from "@/components/app/paper-summary";
import { PageHead } from "@/components/ui";
import { getT, or404, requireSpace } from "@/lib/server";
import { getAttempt } from "@/lib/service";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const a = await or404(getAttempt(u.p, (await params).id));
  return <><PageHead title={`${t("Roll", "रोल")} ${a.roll}${a.name ? `, ${a.name}` : ""}`} sub={`${a.exam.title}, ${a.exam.class_name}`} back={{ href: `/app/exams/${a.exam.id}?tab=papers`, label: t("Papers", "कॉपियाँ") }} /><PaperSummary key={`${a.id}:${a.revision}`} a={a} /></>;
}
