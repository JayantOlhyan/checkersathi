import { Invitations, InviteForm, PersonCard } from "@/components/app/school";
import { PageHead } from "@/components/ui";
import { schoolPeople } from "@/lib/school";
import { getT, orSchool, requireSchool } from "@/lib/server";
export default async function Page() {
  const [t, u] = [await getT(), await requireSchool()];
  const s = await orSchool(schoolPeople(u.p));
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-8"><PageHead title={t("People", "लोग")} sub={t(`${s.people.length} of ${s.seats} places used`, `${s.seats} में से ${s.people.length} जगहें भरी`)} back={{ href: "/app/school", label: t("School", "स्कूल") }} />
    <InviteForm principal={s.principal} classes={s.classes} departments={s.departments} /><Invitations list={s.invites} />
    <section><h2 className="mb-2 text-xl">{t("In this school", "इस स्कूल में")}</h2><ul className="divide-y divide-line border-y border-line">{s.people.map((x) => <PersonCard key={x.id} x={x} principal={s.principal} classes={s.classes} departments={s.departments} />)}</ul></section></div>;
}
