import { Settings } from "@/components/app/settings";
import { PageHead } from "@/components/ui";
import { cookies } from "next/headers";
import { emailOn, freshGoogle } from "@/lib/auth-core";
import { googleOn, REAUTH_MINUTES } from "@/lib/google";
import { SESSION } from "@/lib/http";
import { getT, requireUser } from "@/lib/server";
export default async function Page({ searchParams }: { searchParams: Promise<{ delete?: string }> }) {
  const t = await getT();
  const u = await requireUser();
  const back = (await searchParams).delete === "1" && (await freshGoogle((await cookies()).get(SESSION)?.value, REAUTH_MINUTES));
  const confirm = back ? "google-done" : emailOn() ? "code" : "google";
  return <><PageHead title={t("Account and data", "खाता और डेटा")} back={{ href: "/app/more", label: t("More", "और") }} /><Settings user={{ name: u.name, email: u.email, ui: u.ui_locale, feedback: u.feedback_locale }} confirm={confirm} google={googleOn()} /></>;
}
