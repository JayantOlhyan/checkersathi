import type { Metadata, Viewport } from "next";
import "@fontsource-variable/source-serif-4/wght.css";
import "@fontsource-variable/noto-sans-devanagari/wght.css";
import "@fontsource/kalam/latin-400.css";
import "./globals.css";
import { LocaleProvider } from "@/lib/i18n";
import { getLocale } from "@/lib/server";

export const metadata: Metadata = {
  title: { default: "CheckerSathi | Check papers. Keep the final say.", template: "%s | CheckerSathi" },
  description: "Photograph an answer sheet and its question paper, get suggested marks step by step, then correct and confirm them yourself. No account needed.",
};
export const viewport: Viewport = { themeColor: "#fcf9ef", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body>
        <a href="#main" className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50">
          {locale === "hi" ? "मुख्य सामग्री पर जाएँ" : "Skip to content"}
        </a>
        <LocaleProvider locale={locale}>{children}</LocaleProvider>
      </body>
    </html>
  );
}
