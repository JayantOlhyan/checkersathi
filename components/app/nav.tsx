"use client";
import { Camera, ClipboardCheck, Files, Home, Landmark, MoreHorizontal, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui";
import { useT } from "@/lib/i18n";

export function AppNav({ school }: { school: boolean }) {
  const t = useT();
  const path = usePathname();
  const items = [
    { href: "/app", label: t("Home", "होम"), Icon: Home, on: path === "/app" },
    { href: "/app/exams", label: t("Exams", "परीक्षाएँ"), Icon: Files, on: path.startsWith("/app/exams") && !path.endsWith("/scan") },
    { href: "/app/scan", label: t("Scan", "स्कैन"), Icon: Camera, on: path.endsWith("/scan") || path.endsWith("/pages") },
    { href: "/app/review", label: t("Review", "जाँच"), Icon: ClipboardCheck, on: path.startsWith("/app/review") || path.startsWith("/app/scripts") && !path.endsWith("/pages") },
  ];
  const more = path.startsWith("/app/more") || path.startsWith("/app/settings");
  // The desk needs the height on a phone: its own back link and Confirm bar take over there.
  const desk = path.startsWith("/app/scripts") && path.includes("/review/");
  const link = (on: boolean) => `flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-ctl text-[.85rem] font-semibold lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:px-4 lg:text-base ${on ? "bg-lime" : "hover:bg-sage"}`;
  return (
    <nav aria-label={t("Main", "मुख्य")} className={`${desk ? "max-lg:hidden " : ""}no-print fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas px-2 pb-[max(6px,env(safe-area-inset-bottom))] pt-1.5 lg:sticky lg:top-0 lg:h-dvh lg:w-60 lg:shrink-0 lg:border-r lg:border-t-0 lg:p-5`}>
      <Link href="/app" className="mb-8 hidden lg:inline-flex" aria-label={t("CheckerSathi home", "CheckerSathi होम")}><Logo /></Link>
      <ul className="grid grid-cols-5 gap-1 lg:grid-cols-1">
        {items.map(({ href, label, Icon, on }) => <li key={href}><Link href={href} aria-current={on ? "page" : undefined} className={link(on)}><Icon size={22} aria-hidden />{label}</Link></li>)}
        <li className="hidden lg:block"><Link href="/app/classes" aria-current={path.startsWith("/app/classes") ? "page" : undefined} className={link(path.startsWith("/app/classes"))}><Users size={22} aria-hidden />{t("Classes", "कक्षाएँ")}</Link></li>
        {school && <li className="hidden lg:block"><Link href="/app/school" aria-current={path.startsWith("/app/school") ? "page" : undefined} className={link(path.startsWith("/app/school"))}><Landmark size={22} aria-hidden />{t("School", "स्कूल")}</Link></li>}
        <li><Link href="/app/more" aria-current={more ? "page" : undefined} className={link(more)}><MoreHorizontal size={22} aria-hidden />{t("More", "और")}</Link></li>
      </ul>
    </nav>
  );
}
