import { redirect } from "next/navigation";
import { SignIn } from "@/components/public/sign-in";
import { emailOn, safePath } from "@/lib/auth-core";
import { googleOn } from "@/lib/google";
import { getUser } from "@/lib/server";
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safePath((await searchParams).next);
  const user = await getUser();
  if (user) redirect(user.onboarded_at || next.startsWith("/admin") ? next : "/onboarding");
  return <div className="wrap max-w-lg py-12 lg:py-20"><SignIn mode="in" next={next} google={googleOn()} email={emailOn()} /></div>;
}
