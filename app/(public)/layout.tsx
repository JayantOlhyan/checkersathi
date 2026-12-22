import { Footer, Header } from "@/components/public/header";
import { getUser } from "@/lib/server";
export default async function Layout({ children }: { children: React.ReactNode }) {
  return <><Header signedIn={!!(await getUser())} /><main id="main">{children}</main><Footer /></>;
}
