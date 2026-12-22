import Link from "next/link";
import { NewClass } from "@/components/app/classes";
import { PageHead } from "@/components/ui";
import { getT, requireUser } from "@/lib/server";
import { listClasses } from "@/lib/service";
export default async function Page() {
  const t = await getT();
  const u = await requireUser();
  const list = await listClasses(u.id);
  return <><PageHead title={t("Classes", "कक्षाएँ")} />
    {list.length > 0 && <ul className="mb-8 divide-y divide-line border-y border-line">{list.map((c) => <li key={c.id}><Link href={`/app/classes/${c.id}`} className="flex min-h-16 items-center justify-between gap-3 py-2 hover:bg-sage"><span><strong className="text-lg">{c.name} {c.section}</strong><span className="block text-soft">{c.subject}</span></span><span className="tabular-nums text-soft">{t(`${c.students} students`, `${c.students} विद्यार्थी`)}</span></Link></li>)}</ul>}
    <NewClass /></>;
}
