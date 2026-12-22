import Link from "next/link";
import { Roster } from "@/components/app/classes";
import { PageHead } from "@/components/ui";
import { getT, or404, requireUser } from "@/lib/server";
import { getClass } from "@/lib/service";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const u = await requireUser();
  const c = await or404(getClass(u.id, (await params).id));
  return <><PageHead title={`${c.name} ${c.section}`} sub={c.subject} back={{ href: "/app/classes", label: t("Classes", "कक्षाएँ") }}><Link href={`/app/exams/new?class=${c.id}`} className="btn btn-line">{t("New exam for this class", "इस कक्षा की नई परीक्षा")}</Link></PageHead><Roster classId={c.id} students={c.students} /></>;
}
