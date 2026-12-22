import { headers } from "next/headers";
import { AppNav } from "@/components/app/nav";
import { SpaceBar } from "@/components/app/space";
import { requireSpace } from "@/lib/server";
export const metadata = { title: "App", robots: { index: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireSpace((await headers()).get("x-path") ?? "/app");
  return (
    <div className="lg:flex" data-ws={u.space.id}>
      <AppNav school={u.space.kind === "school"} />
      <main id="main" className="mx-auto w-full min-w-0 max-w-[1200px] px-4 pb-32 pt-5 sm:px-7 lg:pb-16 lg:pt-9">{(u.spaces.length > 1 || u.space.kind === "school") && <SpaceBar space={u.space} spaces={u.spaces} />}{children}</main>
    </div>
  );
}
