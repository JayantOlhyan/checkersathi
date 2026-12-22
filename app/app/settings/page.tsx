import { Settings } from "@/components/app/settings";
import { PageHead } from "@/components/ui";
import { getT, requireUser } from "@/lib/server";
export default async function Page() {
  const t = await getT();
  const u = await requireUser();
  return <><PageHead title={t("Account and data", "खाता और डेटा")} back={{ href: "/app/more", label: t("More", "और") }} /><Settings user={{ name: u.name, email: u.email, ui: u.ui_locale, feedback: u.feedback_locale }} /></>;
}
