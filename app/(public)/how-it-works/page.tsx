import type { Metadata } from "next";
import Link from "next/link";
import { Prose } from "@/components/public/prose";
import { getT } from "@/lib/server";
export const metadata: Metadata = { title: "How it works" };
export default async function Page() {
  const t = await getT();
  return <Prose title={t("How it works", "कैसे काम करता है")} intro={t("Check one paper with AI and no account, or keep a whole pile in an account and mark it by hand.", "बिना खाते के एक कॉपी AI से जाँचें, या पूरा ढेर खाते में रखकर हाथ से जाँचें।")} sections={[
    [t("Check a paper with AI", "AI से कॉपी जाँचें"), <p key="a">{t("Photograph the answer sheet and the question paper. Correct the marking scheme that Google Gemini reads from them. It then suggests marks for each step, with the line it relied on. You confirm every question and download the result. It needs your own Gemini key and no account. For now, use made-up papers or ones you wrote yourself.", "उत्तर पुस्तिका और प्रश्न पत्र की फ़ोटो लें। Google Gemini उनसे जो अंक योजना पढ़े, उसे सुधारें। फिर वह हर चरण के अंक सुझाता है और वह पंक्ति दिखाता है जिस पर सुझाव टिका है। हर प्रश्न आप पक्का करते हैं और परिणाम डाउनलोड करते हैं। इसके लिए आपकी अपनी Gemini key चाहिए, खाता नहीं। अभी केवल बनाई हुई या अपनी लिखी कॉपियाँ डालें।")} <Link href="/check" className="link">{t("Check a paper", "कॉपी जाँचें")}</Link></p>],
    [t("In an account: write the marking scheme", "खाते में: अंक योजना लिखें"), t("Type how many marks each question carries. Split a question into rows if you give step marks. Set either/or questions and say which answer counts if a student attempts both. The scheme can’t be published until it adds up to the exam total.", "हर प्रश्न के अंक लिखें। चरणों पर अंक देते हों तो प्रश्न को पंक्तियों में बाँटें। ‘अथवा’ वाले प्रश्न बनाएँ और तय करें कि दोनों करने पर कौन-सा गिना जाए। योजना का जोड़ परीक्षा के कुल अंकों के बराबर होने पर ही वह प्रकाशित होगी।")],
    [t("Scan a paper", "कॉपी स्कैन करें"), t("Pick the roll number, then photograph each page or choose photos or a PDF. Rotate, reorder or retake pages before you upload.", "रोल नंबर चुनें, फिर हर पन्ने की फ़ोटो लें या फ़ोटो/PDF चुनें। अपलोड से पहले पन्ने घुमाएँ, क्रम बदलें या दोबारा फ़ोटो लें।")],
    [t("Mark each question", "हर प्रश्न जाँचें"), t("See the page beside your scheme. Give marks row by row, or full marks in one tap. Flag anything you can’t read.", "पन्ना और योजना साथ-साथ देखें। पंक्ति-दर-पंक्ति अंक दें, या एक टैप में पूरे अंक दें। जो पढ़ा न जाए उसे चिह्नित करें।")],
    [t("Approve and export", "स्वीकृत करें और निकालें"), t("Approve the paper once every question is settled. Download the register as CSV or Excel, or print it to PDF.", "हर प्रश्न तय होने पर कॉपी स्वीकृत करें। रजिस्टर CSV या Excel में लें, या PDF में प्रिंट करें।")],
    [t("Try it", "आज़माएँ"), <Link key="d" href="/demo" className="link">{t("Mark the sample paper", "नमूना कॉपी जाँचें")}</Link>],
  ]} />;
}
