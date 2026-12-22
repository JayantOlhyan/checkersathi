import { notFound, redirect } from "next/navigation";
import { Join } from "@/components/app/space";
import { Logo } from "@/components/ui";
import { schoolsOn } from "@/lib/auth-core";
import { getT, getUser } from "@/lib/server";
export const metadata = { title: "Join a school", robots: { index: false }, referrer: "no-referrer" as const };
export default async function Page() {
  const [t, u] = [await getT(), await getUser()];
  if (!schoolsOn()) notFound();
  if (u && !u.onboarded_at && !u.terms_version) redirect("/onboarding");
  return <main id="main" className="mx-auto grid min-h-dvh w-full max-w-lg content-start gap-8 px-4 py-8"><Logo /><h1 className="text-3xl">{t("Join your school", "अपने स्कूल से जुड़ें")}</h1><Join email={u?.email ?? null} /></main>;
}
