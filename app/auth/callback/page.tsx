import Link from "next/link";
import { getT } from "@/lib/server";
/** Where a Google sign-in lands when it was cancelled, reused or refused. */
export default async function Page({ searchParams }: { searchParams: Promise<{ why?: string }> }) {
  const t = await getT();
  const { why } = await searchParams;
  const text = why === "google_email" ? t("Google does not run the mailbox for that address, so it can’t confirm it is yours. Use a Gmail or Google Workspace account, or an emailed code.", "उस पते का मेलबॉक्स Google नहीं चलाता, इसलिए वह पुष्टि नहीं कर सकता कि पता आपका है। Gmail या Google Workspace खाता इस्तेमाल करें, या ईमेल कोड लें।")
    : why === "google_other" ? t("This email already belongs to an account opened with a different Google account. Contact the person who runs CheckerSathi.", "इस ईमेल का खाता किसी दूसरे Google खाते से खुला है। CheckerSathi चलाने वाले से संपर्क करें।")
    : t("It was cancelled, or this link was already used. Nothing changed in your account.", "यह रद्द हुआ, या यह लिंक पहले ही इस्तेमाल हो चुका है। आपके खाते में कुछ नहीं बदला।");
  return <main id="main" className="wrap max-w-lg py-20"><h1 className="text-3xl">{t("Sign-in did not finish", "साइन इन पूरा नहीं हुआ")}</h1>
    <p className="my-4 text-soft">{text}</p>
    <Link href="/sign-in" className="btn btn-primary">{t("Back to sign-in", "साइन इन पर लौटें")}</Link></main>;
}
