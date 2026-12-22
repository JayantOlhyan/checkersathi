import Link from "next/link";
import { Roster } from "@/components/app/classes";
import { PageHead } from "@/components/ui";
import { getT, or404, requireSpace } from "@/lib/server";
import { getClass } from "@/lib/service";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const c = await or404(getClass(u.p, (await params).id));
  return <><PageHead title={`${c.name} ${c.section}`} sub={c.subject} back={{ href: "/app/classes", label: t("Classes", "कक्षाएँ") }}>{c.can.exam && <Link href={`/app/exams/new?class=${c.id}`} className="btn btn-line">{t("New exam for this class", "इस कक्षा की नई परीक्षा")}</Link>}</PageHead><Roster classId={c.id} students={c.students} edit={c.can.roster} /></>;
}
