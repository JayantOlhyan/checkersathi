import type { Metadata } from "next";
import { Prose } from "@/components/public/prose";
import { getT } from "@/lib/server";
export const metadata: Metadata = { title: "Help" };
export default async function Page() {
  const t = await getT();
  return <Prose title={t("Help", "सहायता")} sections={[
    [t("The camera does not open", "कैमरा नहीं खुल रहा"), t("Allow the camera for this site in your browser settings, then reload. You can always use “Choose photos” or “Choose PDF” instead.", "ब्राउज़र सेटिंग में इस साइट को कैमरे की अनुमति दें और रीलोड करें। इसके बदले ‘फ़ोटो चुनें’ या ‘PDF चुनें’ भी इस्तेमाल कर सकते हैं।")],
    [t("The sign-in code did not arrive", "साइन इन कोड नहीं आया"), t("Check spam and the spelling of the address, wait for the timer, then send a new code. Only the newest code works.", "स्पैम और ईमेल पते की वर्तनी देखें, टाइमर पूरा होने दें, फिर नया कोड मँगाएँ। केवल सबसे नया कोड चलता है।")],
    [t("The connection dropped while uploading", "अपलोड के बीच इंटरनेट चला गया"), t("Keep the page open. Pages that failed stay on your phone, and “Try failed pages again” sends only those. If you close the page before uploading, those photos are lost.", "पन्ना खुला रखें। जो पन्ने नहीं गए वे आपके फ़ोन पर रहते हैं, और ‘बचे पन्ने फिर भेजें’ केवल उन्हीं को भेजता है। अपलोड से पहले पन्ना बंद किया तो वे फ़ोटो खो जाएँगी।")],
    [t("I approved the wrong mark", "ग़लत अंक स्वीकृत हो गया"), t("Open the paper, choose Reopen and write a short reason. Fix the mark and approve again.", "कॉपी खोलें, ‘फिर खोलें’ चुनें और छोटा कारण लिखें। अंक ठीक करके दोबारा स्वीकृत करें।")],
    [t("My school uses CheckerSathi", "मेरा स्कूल CheckerSathi इस्तेमाल करता है"), t("Open the invitation link the school sends you and sign in with the email it was made for. “Working in” at the top then switches between the school and your private classes. Each keeps its own papers. If you don’t see a class, ask the school office to give it to you.", "स्कूल का भेजा आमंत्रण लिंक खोलें और उसी ईमेल से साइन इन करें जिसके लिए वह बना है। फिर ऊपर ‘अभी यहाँ’ से स्कूल और अपनी निजी कक्षाओं के बीच बदलें। दोनों की कॉपियाँ अलग रहती हैं। कोई कक्षा न दिखे तो स्कूल कार्यालय से माँगें।")],
    [t("Accessibility", "सुगम्यता"), t("The app is built to work with a keyboard, a screen reader, text zoom and reduced motion. Page photos have no text version, so marking a scanned paper needs sight or an assistant.", "ऐप कीबोर्ड, स्क्रीन रीडर, बड़े अक्षर और कम मोशन के साथ चलने के लिए बना है। पन्नों की फ़ोटो का लिखित रूप नहीं है, इसलिए स्कैन की हुई कॉपी जाँचने के लिए देखना या किसी सहायक की मदद ज़रूरी है।"), "accessibility"],
  ]} />;
}
