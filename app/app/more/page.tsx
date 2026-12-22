import Link from "next/link";
import { PageHead } from "@/components/ui";
import { SignOut } from "@/components/app/settings";
import { LanguageToggle } from "@/components/public/header";
import { isAdmin } from "@/lib/admin";
import { getT, requireSpace } from "@/lib/server";
export default async function Page() {
  const t = await getT();
  const u = await requireSpace();
  const items = [["/app/classes", t("Classes", "कक्षाएँ")], ...(u.space.kind === "school" ? [["/app/school", t("School", "स्कूल")]] : []), ["/app/settings", t("Account and data", "खाता और डेटा")], ["/app/settings/plan", t("Your plan", "आपका प्लान")], ["/app/settings/connections", t("AI connections", "AI कनेक्शन")], ["/demo", t("Sample paper", "नमूना कॉपी")], ["/help", t("Help", "सहायता")], ["/", t("Visit website", "वेबसाइट देखें")], ...(isAdmin(u.email) ? [["/admin", t("Admin", "एडमिन")]] : [])];
  return <div className="max-w-2xl"><PageHead title={t("More", "और")} sub={u.email} /><ul className="mb-6 divide-y divide-line border-y border-line">{items.map(([h, l]) => <li key={h}><Link className="flex min-h-14 items-center justify-between font-semibold hover:bg-sage" href={h}>{l}<span aria-hidden>→</span></Link></li>)}</ul><div className="flex flex-wrap items-center justify-between gap-4"><LanguageToggle /><SignOut /></div></div>;
}
