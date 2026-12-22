"use client";
import { Notice } from "@/components/ui";
import { useT } from "@/lib/i18n";
export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useT();
  return <Notice tone="error" action={<button className="btn btn-line" onClick={reset}>{t("Try again", "फिर कोशिश करें")}</button>}>{t("This page could not load. Your saved marks are not affected.", "यह पन्ना नहीं खुल सका। आपके सहेजे हुए अंक सुरक्षित हैं।")}</Notice>;
}
