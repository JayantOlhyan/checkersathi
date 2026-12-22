import { redirect } from "next/navigation";
import { NewExam } from "@/components/app/exam-setup";
import { PageHead } from "@/components/ui";
import { getT, requireSpace } from "@/lib/server";
import { listClasses } from "@/lib/service";
export default async function Page({ searchParams }: { searchParams: Promise<{ class?: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const classes = (await listClasses(u.p)).filter((c) => c.teach);
  if (!classes.length) redirect("/app/classes");
  return <><PageHead title={t("New exam", "नई परीक्षा")} back={{ href: "/app/exams", label: t("Exams", "परीक्षाएँ") }} /><NewExam classes={classes} preset={(await searchParams).class} increment={u.onboarding.increment ?? 1} /></>;
}
