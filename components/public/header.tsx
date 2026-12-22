"use client";
import { ChevronDown, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/lib/i18n";
import { Logo } from "@/components/ui";

function rememberLanguage(l: string) { document.cookie = `cs_lang=${l};path=/;max-age=31536000;samesite=lax`; }

export function LanguageToggle() {
  const locale = useLocale();
  const router = useRouter();
  const set = (l: string) => { rememberLanguage(l); router.refresh(); };
  return (
    <div role="group" aria-label="Language / भाषा" className="flex rounded-full border border-control p-0.5 text-[.95rem] font-semibold">
      {([["en", "EN"], ["hi", "हिन्दी"]] as const).map(([l, name]) => (
        <button key={l} type="button" lang={l} aria-pressed={locale === l} onClick={() => set(l)}
          className={`min-h-10 rounded-full px-3 transition-colors ${locale === l ? "bg-forest text-white" : "hover:bg-sage"}`}>{name}</button>
      ))}
    </div>
  );
}

function Products() {
  const t = useT();
  const items = [
    { name: "TeacherSathi", copy: t("Prepare lessons", "पाठ तैयार करें"), href: "https://teacher-sathi.online/" },
    { name: "GateSathi", copy: t("Manage visits at the school gate", "स्कूल गेट पर आगंतुक सँभालें"), href: "https://gate-sathi.netlify.app/" },
    { name: "CheckerSathi", copy: t("Review papers. You are here.", "कॉपियाँ जाँचें। आप यहीं हैं।"), href: "/" },
  ];
  return (
    <ul className="grid gap-1">
      {items.map((i) => (
        <li key={i.name}><a href={i.href} aria-current={i.href === "/" ? "page" : undefined} className="block rounded-ctl px-4 py-3 hover:bg-sage aria-[current]:bg-sage">
          <strong className="font-display text-lg">{i.name}</strong><span className="block text-[.95rem] text-soft">{i.copy}</span></a></li>
      ))}
    </ul>
  );
}

export function Header({ signedIn }: { signedIn: boolean }) {
  const t = useT();
  const path = usePathname();
  const [open, setOpen] = useState<null | "products" | "menu">(null);
  const root = useRef<HTMLElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [seen, setSeen] = useState(path);
  if (seen !== path) { setSeen(path); setOpen(null); }
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(null); opener.current?.focus(); } };
    const out = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(null); };
    document.addEventListener("keydown", key); document.addEventListener("pointerdown", out);
    return () => { document.removeEventListener("keydown", key); document.removeEventListener("pointerdown", out); };
  }, [open]);
  const toggle = (k: "products" | "menu", e: React.MouseEvent<HTMLElement>) => { opener.current = e.currentTarget; setOpen(open === k ? null : k); };
  const enter = signedIn ? { href: "/app", label: t("Open app", "ऐप खोलें") } : { href: "/sign-in", label: t("Sign in", "साइन इन") };
  return (
    <header ref={root} className="no-print sticky top-0 z-40 border-b border-line bg-canvas">
      <div className="wrap flex h-16 items-center justify-between gap-3">
        <Link href="/" aria-label={t("CheckerSathi home", "CheckerSathi मुखपृष्ठ")}><Logo /></Link>
        <div className="hidden items-center gap-1 lg:flex">
          <div className="relative">
            <button type="button" className="btn btn-quiet text-ink" aria-expanded={open === "products"} aria-controls="products" onClick={(e) => toggle("products", e)}>
              {t("Products", "उत्पाद")} <ChevronDown size={18} aria-hidden className={`transition-transform ${open === "products" ? "rotate-180" : ""}`} />
            </button>
            <nav id="products" aria-label={t("Products", "उत्पाद")} hidden={open !== "products"} className="panel absolute right-0 top-full mt-2 w-80 p-2"><Products /></nav>
          </div>
          <Link href="/how-it-works" className="btn btn-quiet text-ink">{t("How it works", "कैसे काम करता है")}</Link>
          <LanguageToggle />
          <Link href={enter.href} className="btn btn-line ml-3">{enter.label}</Link>
          <Link href="/check" className="btn btn-primary ml-2">{t("Check with AI", "AI से जाँचें")}</Link>
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <span className="hidden min-[420px]:block"><LanguageToggle /></span>
          <button type="button" className="btn btn-quiet text-ink" aria-expanded={open === "menu"} aria-controls="menu" aria-label={t("Menu", "मेन्यू")} onClick={(e) => toggle("menu", e)}>
            {open === "menu" ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
        </div>
      </div>
      <div id="menu" hidden={open !== "menu"} className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line lg:hidden">
        <div className="wrap grid gap-3 py-4">
          <Link href="/check" className="btn btn-primary">{t("Check with AI", "AI से जाँचें")}</Link>
          <Link href={enter.href} className="btn btn-line">{enter.label}</Link>
          <Link href="/demo" className="btn btn-quiet justify-start text-ink">{t("Try demo", "डेमो देखें")}</Link>
          <Link href="/how-it-works" className="btn btn-quiet justify-start text-ink">{t("How it works", "कैसे काम करता है")}</Link>
          <details><summary className="flex min-h-12 items-center justify-between px-3 font-semibold">{t("Products", "उत्पाद")}<ChevronDown size={18} aria-hidden /></summary><Products /></details>
          <div className="px-3 min-[420px]:hidden"><LanguageToggle /></div>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  const t = useT();
  const link = "inline-flex min-h-11 items-center hover:underline";
  return (
    <footer className="on-dark no-print bg-forest text-white">
      <div className="wrap grid gap-8 py-12 sm:grid-cols-3">
        <div><p className="font-display text-2xl font-semibold">CheckerSathi</p><p className="mt-2 max-w-xs text-white/85">{t("Part of the TeacherSathi family.", "TeacherSathi परिवार का हिस्सा।")}</p></div>
        <nav aria-label={t("CheckerSathi pages", "CheckerSathi के पन्ने")} className="grid content-start">
          <Link className={link} href="/help">{t("Help", "सहायता")}</Link>
          <Link className={link} href="/privacy">{t("Privacy", "गोपनीयता")}</Link>
          <Link className={link} href="/terms">{t("Terms", "शर्तें")}</Link>
          <Link className={link} href="/help#accessibility">{t("Accessibility", "सुगम्यता")}</Link>
        </nav>
        <nav aria-label={t("TeacherSathi family", "TeacherSathi परिवार")} className="grid content-start">
          <a className={link} href="https://teacher-sathi.online/">TeacherSathi</a>
          <a className={link} href="https://gate-sathi.netlify.app/">GateSathi</a>
        </nav>
      </div>
    </footer>
  );
}
