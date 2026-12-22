import { headers } from "next/headers";
import { AppNav } from "@/components/app/nav";
import { requireUser } from "@/lib/server";
export const metadata = { title: "App", robots: { index: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireUser((await headers()).get("x-path") ?? "/app");
  return (
    <div className="lg:flex">
      <AppNav />
      <main id="main" className="mx-auto w-full min-w-0 max-w-[1200px] px-4 pb-32 pt-5 sm:px-7 lg:pb-16 lg:pt-9">{children}</main>
    </div>
  );
}
