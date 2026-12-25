import type { Metadata } from "next";
import { Prose } from "@/components/public/prose";
import { getT } from "@/lib/server";
export const metadata: Metadata = { title: "Terms" };
export default async function Page() {
  const t = await getT();
  return <Prose title={t("Terms", "शर्तें")} intro={t("Pilot draft, version 2026-12-22. Not yet reviewed by a lawyer.", "पायलट मसौदा, संस्करण 2026-12-22। अभी वकील ने इसकी समीक्षा नहीं की है।")} sections={[
    [t("Your decisions", "आपके निर्णय"), t("You decide every mark. Check the result before you share or submit it.", "हर अंक आप तय करते हैं। परिणाम साझा या जमा करने से पहले जाँच लें।")],
    [t("Permission to upload", "अपलोड की अनुमति"), t("Upload someone else’s paper only with their permission. If they are under 18, you need a parent or guardian’s permission. If you teach at an institution, follow its rules too.", "किसी और की कॉपी उनकी अनुमति से ही अपलोड करें। उनकी उम्र 18 से कम हो तो माता-पिता या अभिभावक की अनुमति चाहिए। किसी संस्था में पढ़ाते हों तो उसके नियम भी मानें।")],
    [t("Your data", "आपका डेटा"), t("CheckerSathi claims no ownership of the papers or marks. You can export or delete them at any time.", "कॉपियों और अंकों पर CheckerSathi का कोई मालिकाना दावा नहीं है। आप उन्हें कभी भी निकाल या हटा सकते हैं।")],
    [t("Pilot software", "पायलट सॉफ़्टवेयर"), t("This is an early version. Keep the paper originals until results are final.", "यह शुरुआती संस्करण है। परिणाम पक्के होने तक असली कॉपियाँ सँभालकर रखें।")],
  ]} />;
}
