import { headers } from "next/headers";
import { AdminNav } from "@/components/app/admin";
import { requireAdmin } from "@/lib/server";
export const metadata = { title: "Admin", robots: { index: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireAdmin((await headers()).get("x-path") ?? "/admin");
  return <><AdminNav email={u.email} /><main id="main" className="wrap pb-20 pt-8">{children}</main></>;
}
