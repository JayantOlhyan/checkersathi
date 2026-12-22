import { redirect } from "next/navigation";
import { Onboarding } from "@/components/app/onboarding";
import { getUser } from "@/lib/server";
import { listClasses } from "@/lib/service";
export default async function Page() {
  const u = await getUser();
  if (!u) redirect("/sign-in?next=/onboarding");
  if (u.onboarded_at) redirect("/app");
  if (!u.space) redirect("/workspaces");
  return <div data-ws={u.space.id}><Onboarding user={{ name: u.name, feedback: u.feedback_locale, step: u.onboarding.step, increment: u.onboarding.increment ?? 1, terms: !!u.terms_version }} classes={await listClasses({ id: u.id, ws: u.space.id })} /></div>;
}
