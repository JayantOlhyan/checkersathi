import type { Metadata } from "next";
import { Prose } from "@/components/public/prose";
import { getT } from "@/lib/server";
export const metadata: Metadata = { title: "Privacy" };
export default async function Page() {
  const t = await getT();
  return <Prose title={t("Privacy", "गोपनीयता")} intro={t("Pilot draft, version 2026-12-22. A school should agree to this in writing before real pupils’ papers are used.", "पायलट मसौदा, संस्करण 2026-12-22। असली विद्यार्थियों की कॉपियाँ इस्तेमाल करने से पहले स्कूल की लिखित सहमति लें।")} sections={[
    [t("What is stored", "क्या रखा जाता है"), t("Your email, name and language. The classes, roll numbers and pupil names you enter. Photos of pages, your marks and comments, and a log of changes.", "आपका ईमेल, नाम और भाषा। आपके डाले हुए कक्षा, रोल नंबर और विद्यार्थियों के नाम। पन्नों की फ़ोटो, आपके अंक और टिप्पणियाँ, और बदलावों का रिकॉर्ड।")],
    [t("You can work without names", "नाम के बिना भी काम चलेगा"), t("Roll numbers are enough. Pupil names are optional everywhere.", "रोल नंबर काफ़ी है। विद्यार्थी का नाम हर जगह वैकल्पिक है।")],
    [t("Where photos go", "फ़ोटो कहाँ जाती हैं"), t("Photos are resized on your phone, which also removes the location and camera details stored inside them. They then go to the CheckerSathi server. They are not sent to any AI service, used to train models or put on a public link.", "फ़ोटो आपके फ़ोन पर ही छोटी की जाती हैं, जिससे उनमें छिपी जगह और कैमरे की जानकारी भी हट जाती है। फिर वे CheckerSathi सर्वर पर जाती हैं। वे न किसी AI सेवा को भेजी जाती हैं, न मॉडल सिखाने में लगती हैं, न सार्वजनिक लिंक पर रखी जाती हैं।")],
    [t("Who can see them", "कौन देख सकता है"), t("Only you, when signed in. The person who runs the server can reach the database, as with any hosted service.", "साइन इन करने पर केवल आप। हर होस्टेड सेवा की तरह, सर्वर चलाने वाला व्यक्ति डेटाबेस तक पहुँच सकता है।")],
    [t("Deleting", "हटाना"), t("Deleting a paper, an exam or your account removes its photos, marks and approvals from the live database. Copies in the hosting provider’s backups last until those backups expire. Files you have already exported are yours to delete.", "कॉपी, परीक्षा या खाता हटाने पर उसकी फ़ोटो, अंक और स्वीकृतियाँ चालू डेटाबेस से हट जाती हैं। होस्टिंग सेवा के बैकअप में प्रतियाँ बैकअप ख़त्म होने तक रहती हैं। जो फ़ाइलें आप पहले ही निकाल चुके हैं, उन्हें आपको ख़ुद हटाना होगा।")],
    [t("Cookies", "कुकीज़"), t("One cookie keeps you signed in and one remembers your language. There is no analytics or advertising.", "एक कुकी आपको साइन इन रखती है और एक आपकी भाषा याद रखती है। कोई एनालिटिक्स या विज्ञापन नहीं है।")],
  ]} />;
}
