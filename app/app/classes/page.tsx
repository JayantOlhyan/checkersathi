import Link from "next/link";
import { NewClass } from "@/components/app/classes";
import { PageHead } from "@/components/ui";
import { getT, requireSpace } from "@/lib/server";
import { can } from "@/lib/access";
import { listClasses, myAccess } from "@/lib/service";
export default async function Page() {
  const t = await getT();
  const u = await requireSpace();
  const [list, may] = await Promise.all([listClasses(u.p), myAccess(u.p)]);
  return <><PageHead title={t("Classes", "कक्षाएँ")} />
    {list.length > 0 && <ul className="mb-8 divide-y divide-line border-y border-line">{list.map((c) => <li key={c.id}><Link href={`/app/classes/${c.id}`} className="flex min-h-16 items-center justify-between gap-3 py-2 hover:bg-sage"><span><strong className="text-lg">{c.name} {c.section}</strong><span className="block text-soft">{c.subject}</span></span><span className="tabular-nums text-soft">{t(`${c.students} pupils`, `${c.students} विद्यार्थी`)}</span></Link></li>)}</ul>}
    {can(may, "class.create", null) ? <NewClass /> : <p className="text-soft">{t("The school office adds classes and says who teaches them.", "कक्षाएँ स्कूल कार्यालय जोड़ता है और वही तय करता है कि कौन पढ़ाएगा।")}</p>}</>;
}
