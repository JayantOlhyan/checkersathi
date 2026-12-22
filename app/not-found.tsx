import Link from "next/link";
import { getT } from "@/lib/server";
export default async function NotFound() {
  const t = await getT();
  return <main id="main" className="wrap max-w-lg py-20"><h1 className="text-3xl">{t("Page not found", "पन्ना नहीं मिला")}</h1><p className="my-4 text-soft">{t("It may have been deleted, or it belongs to another account.", "शायद यह हटा दिया गया है, या किसी दूसरे खाते का है।")}</p><Link className="btn btn-primary" href="/app">{t("Go to home", "होम पर जाएँ")}</Link></main>;
}
