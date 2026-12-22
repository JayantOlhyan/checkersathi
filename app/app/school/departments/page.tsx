import { Departments } from "@/components/app/school";
import { PageHead } from "@/components/ui";
import { schoolDepartments } from "@/lib/school";
import { getT, orSchool, requireSchool } from "@/lib/server";
export default async function Page() {
  const [t, u] = [await getT(), await requireSchool()];
  const s = await orSchool(schoolDepartments(u.p));
  return <><PageHead title={t("Departments", "विभाग")} sub={t("A head of department reads and, if the school chooses, approves the papers of every class in it.", "विभागाध्यक्ष अपने विभाग की हर कक्षा की कॉपियाँ पढ़ते हैं और स्कूल चाहे तो स्वीकृत भी करते हैं।")} back={{ href: "/app/school", label: t("School", "स्कूल") }} /><Departments list={s.departments} classes={s.classes} /></>;
}
