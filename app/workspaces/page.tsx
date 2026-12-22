import { redirect } from "next/navigation";
import { SignOut } from "@/components/app/settings";
import { SpacePicker } from "@/components/app/space";
import { Logo } from "@/components/ui";
import { getT, requireUser } from "@/lib/server";
export const metadata = { title: "Choose a workspace", robots: { index: false } };
export default async function Page() {
  const [t, u] = [await getT(), await requireUser("/workspaces")];
  if (u.space && u.spaces.length === 1) redirect("/app");
  return <main id="main" className="mx-auto grid min-h-dvh w-full max-w-lg content-start gap-8 px-4 py-8"><Logo />
    <div><h1 className="text-3xl">{t("Where do you want to work?", "कहाँ काम करना है?")}</h1><p className="mt-2 text-soft">{u.spaces.length ? t("Each one keeps its own classes and papers.", "हर जगह की अपनी कक्षाएँ और कॉपियाँ हैं।") : t("You are not part of any workspace now. Open a new invitation link from your school.", "अभी आप किसी कार्यक्षेत्र में नहीं हैं। स्कूल का नया आमंत्रण लिंक खोलें।")}</p></div>
    <SpacePicker spaces={u.spaces} /><SignOut /></main>;
}
