import Link from "next/link";
import { getT } from "@/lib/server";
/** No sign-in provider redirects here yet, so any visit is a stale or cancelled one. */
export default async function Page() {
  const t = await getT();
  return <main id="main" className="wrap max-w-lg py-20"><h1 className="text-3xl">{t("Sign-in did not finish", "साइन इन पूरा नहीं हुआ")}</h1>
    <p className="my-4 text-soft">{t("It was cancelled, or this link was already used. Nothing changed in your account.", "यह रद्द हुआ, या यह लिंक पहले ही इस्तेमाल हो चुका है। आपके खाते में कुछ नहीं बदला।")}</p>
    <Link href="/sign-in" className="btn btn-primary">{t("Sign in with email", "ईमेल से साइन इन करें")}</Link></main>;
}
