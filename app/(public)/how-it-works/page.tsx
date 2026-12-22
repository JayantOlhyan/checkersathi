import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/public/prose";
import { getT } from "@/lib/server";
export const metadata: Metadata = { title: "How it works" };
export default async function Page() {
  const t = await getT();
  return <Prose title={t("How it works", "कैसे काम करता है")} intro={t("Set up the exam once, then scan and mark one pupil at a time.", "परीक्षा एक बार तैयार करें, फिर एक-एक विद्यार्थी की कॉपी स्कैन करके जाँचें।")} sections={[
    [t("Write the marking scheme", "अंक योजना लिखें"), t("Type how many marks each question carries. Split a question into rows if you give step marks. Set either/or questions and say which answer counts if a pupil attempts both. The scheme can’t be published until it adds up to the exam total.", "हर प्रश्न के अंक लिखें। चरणों पर अंक देते हों तो प्रश्न को पंक्तियों में बाँटें। ‘अथवा’ वाले प्रश्न बनाएँ और तय करें कि दोनों करने पर कौन-सा गिना जाए। योजना का जोड़ परीक्षा के कुल अंकों के बराबर होने पर ही वह प्रकाशित होगी।")],
    [t("Scan a paper", "कॉपी स्कैन करें"), t("Pick the roll number, then photograph each page or choose photos or a PDF. Rotate, reorder or retake pages before you upload.", "रोल नंबर चुनें, फिर हर पन्ने की फ़ोटो लें या फ़ोटो/PDF चुनें। अपलोड से पहले पन्ने घुमाएँ, क्रम बदलें या दोबारा फ़ोटो लें।")],
    [t("Mark each question", "हर प्रश्न जाँचें"), t("See the page beside your scheme. Give marks row by row, or full marks in one tap. Flag anything you can’t read.", "पन्ना और योजना साथ-साथ देखें। पंक्ति-दर-पंक्ति अंक दें, या एक टैप में पूरे अंक दें। जो पढ़ा न जाए उसे चिह्नित करें।")],
    [t("Approve and export", "स्वीकृत करें और निकालें"), t("Approve the paper once every question is settled. Download the register as CSV or Excel, or print it to PDF.", "हर प्रश्न तय होने पर कॉपी स्वीकृत करें। रजिस्टर CSV या Excel में लें, या PDF में प्रिंट करें।")],
    [t("Suggested marks, on trial", "सुझाए गए अंक, ट्रायल में"), <p key="a">{t("Google Gemini can read a test paper and suggest marks for each step. It needs your own Gemini key and no account.", "Google Gemini जाँच वाली कॉपी पढ़कर हर चरण के अंक सुझा सकता है। इसके लिए आपकी अपनी Gemini key चाहिए, खाता नहीं।")} <Link href="/check" className="link">{t("Check a paper with AI", "AI से कॉपी जाँचें")}</Link></p>],
    [t("Try it", "आज़माएँ"), <Link key="d" href="/demo" className="link">{t("Mark the sample paper", "नमूना कॉपी जाँचें")}</Link>],
  ]} />;
}
