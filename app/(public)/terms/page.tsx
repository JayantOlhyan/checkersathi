import type { Metadata } from "next";
import { Prose } from "@/components/public/prose";
import { getT } from "@/lib/server";
export const metadata: Metadata = { title: "Terms" };
export default async function Page() {
  const t = await getT();
  return <Prose title={t("Terms", "शर्तें")} intro={t("Pilot draft, version 2026-12-22. Not yet reviewed by a lawyer.", "पायलट मसौदा, संस्करण 2026-12-22। अभी वकील ने इसकी समीक्षा नहीं की है।")} sections={[
    [t("Your decisions", "आपके निर्णय"), t("You decide every mark. Check the register before you share or submit it.", "हर अंक आप तय करते हैं। रजिस्टर साझा या जमा करने से पहले जाँच लें।")],
    [t("Permission to upload", "अपलोड की अनुमति"), t("Upload pupils’ papers only if your school allows it.", "विद्यार्थियों की कॉपियाँ तभी अपलोड करें जब आपका स्कूल इसकी अनुमति दे।")],
    [t("Your data", "आपका डेटा"), t("The papers and marks belong to you and your school. You can export or delete them at any time.", "कॉपियाँ और अंक आपके और आपके स्कूल के हैं। आप उन्हें कभी भी निकाल या हटा सकते हैं।")],
    [t("Pilot software", "पायलट सॉफ़्टवेयर"), t("This is an early version. Keep the paper originals until results are final.", "यह शुरुआती संस्करण है। परिणाम पक्के होने तक असली कॉपियाँ सँभालकर रखें।")],
  ]} />;
}
