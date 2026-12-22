import { redirect } from "next/navigation";
import { PageEditor } from "@/components/app/page-editor";
import { PageHead } from "@/components/ui";
import { getT, or404, requireSpace } from "@/lib/server";
import { getAttempt, getRegister } from "@/lib/service";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const a = await or404(getAttempt(u.p, (await params).id));
  if (!a.can.mark) redirect(`/app/scripts/${a.id}`);
  const { rows } = await getRegister(u.p, a.exam.id);
  const at = rows.findIndex((r) => r.roll === a.roll);
  const next = [...rows.slice(at + 1), ...rows.slice(0, at)].find((r) => r.status === "unscanned")?.roll ?? null;
  return <><PageHead title={t("Pages", "पन्ने")} sub={a.exam.title} /><PageEditor key={a.id} a={a} nextRoll={next} /></>;
}
