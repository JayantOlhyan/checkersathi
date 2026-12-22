import Link from "next/link";
import { LeaveSchool, ProgressTable, SchoolSettings } from "@/components/app/school";
import { PageHead } from "@/components/ui";
import { schoolHome } from "@/lib/school";
import { getLocale, getT, requireSchool } from "@/lib/server";
import { fmtDay } from "@/lib/util";
export default async function Page() {
  const [t, l, u] = [await getT(), await getLocale(), await requireSchool()];
  const s = await schoolHome(u.p);
  const said: Record<string, string> = {
    "school.settings": t("Settings changed", "सेटिंग बदली"), "school.invite": t("Invitation made", "आमंत्रण बना"), "school.invite_cancel": t("Invitation cancelled", "आमंत्रण रद्द"), "school.member_join": t("Joined the school", "स्कूल से जुड़े"),
    "school.member_leave": t("Left the school", "स्कूल छोड़ा"), "school.member_suspend": t("Access paused", "पहुँच रोकी"), "school.member_restore": t("Access restored", "पहुँच लौटाई"), "school.member_remove": t("Removed from the school", "स्कूल से हटाया"),
    "school.role_give": t("Role given", "भूमिका दी"), "school.role_take": t("Role removed", "भूमिका हटाई"), "school.class_assign": t("Class given", "कक्षा दी"), "school.class_unassign": t("Class removed", "कक्षा हटाई"),
    "school.department_add": t("Department added", "विभाग जोड़ा"), "school.department_rename": t("Department renamed", "विभाग का नाम बदला"), "school.department_close": t("Department closed", "विभाग बंद"), "school.department_link": t("Class put in a department", "कक्षा विभाग में जोड़ी"), "school.department_unlink": t("Class taken out of a department", "कक्षा विभाग से हटाई"),
    "school.exam_purge": t("Exam erased", "परीक्षा मिटाई"),
  };
  const roles: Record<string, string> = { principal: t("Principal", "प्रधानाचार्य"), admin: t("School admin", "स्कूल एडमिन") };
  const yours = [...s.roles.filter((r) => roles[r]).map((r) => roles[r]), ...s.heads.map((d) => t(`Head of ${d}`, `${d} के विभागाध्यक्ष`)), ...s.teaches.map((c) => t(`Teacher of ${c}`, `${c} के शिक्षक`))];
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-10"><div><PageHead title={u.space.name} />
    <h2 className="text-xl">{t("What you do here", "यहाँ आपका काम")}</h2>{yours.length ? <ul className="mt-1">{yours.map((y) => <li key={y}>{y}</li>)}</ul> : <p className="mt-1 text-soft">{t("Nothing yet. The school office gives you classes.", "अभी कुछ नहीं। स्कूल कार्यालय आपको कक्षाएँ देगा।")}</p>}
    {s.lead && <div className="mt-5 flex flex-wrap gap-3"><Link href="/app/school/people" className="btn btn-primary">{t("People and invitations", "लोग और आमंत्रण")}</Link><Link href="/app/school/departments" className="btn btn-line">{t("Departments", "विभाग")}</Link><Link href="/app/classes" className="btn btn-line">{t("Classes", "कक्षाएँ")}</Link></div>}</div>
    {s.principal && <section className="grid grid-cols-[minmax(0,1fr)] gap-3"><h2 className="text-xl">{t("Progress", "प्रगति")}</h2><ProgressTable rows={s.progress} /></section>}
    {s.lead && <SchoolSettings key={`${u.space.name}${s.approval}`} name={u.space.name} approval={s.approval} principal={s.principal} />}
    {s.lead && s.log.length > 0 && <section><h2 className="mb-2 text-xl">{t("Recent changes", "हाल के बदलाव")}</h2><ul className="divide-y divide-line border-y border-line">{s.log.map((x) => <li key={x.id} className="flex justify-between gap-4 py-2"><span className="min-w-0 [overflow-wrap:anywhere]">{said[x.action] ?? x.action}{x.about && `: ${x.about}`}<span className="block text-[.95rem] text-soft">{x.by ?? t("Someone who left", "जो स्कूल छोड़ चुके हैं")}</span></span><span className="shrink-0 text-soft">{fmtDay(x.at, l, true)}</span></li>)}</ul></section>}
    <LeaveSchool name={u.space.name} /></div>;
}
