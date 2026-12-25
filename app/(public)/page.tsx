import Link from "next/link";
import { HeroPaper, Story, TryIt } from "@/components/public/story";
import { StatusChip } from "@/components/ui";
import { emailOn } from "@/lib/auth-core";
import { googleOn } from "@/lib/google";
import { getT, getUser } from "@/lib/server";

export default async function Landing() {
  const t = await getT();
  const user = await getUser();
  const accounts = emailOn() || googleOn();
  const h2 = "text-[clamp(1.8rem,1.3rem+2vw,2.9rem)]";
  const faq = [
    [t("Who is it for?", "यह किसके लिए है?"), t("Anyone with exam papers to check: teachers, home tutors, coaching teachers, or you checking a test you wrote yourself. You don’t need to belong to an institution.", "जिसके पास भी जाँचने के लिए कॉपियाँ हों: शिक्षक, होम ट्यूटर, कोचिंग पढ़ाने वाले, या अपना ही लिखा टेस्ट जाँचने वाले। किसी संस्था से जुड़ा होना ज़रूरी नहीं।")],
    [t("Can I check someone else’s paper with AI?", "क्या किसी और की कॉपी AI से जाँच सकते हैं?"), t("Not yet. Use made-up papers or ones you wrote yourself. With a free Gemini key, Google may use what you send and people may read it.", "अभी नहीं। बनाई हुई या अपनी लिखी कॉपियाँ ही डालें। मुफ़्त Gemini key पर Google भेजी गई चीज़ें इस्तेमाल कर सकता है और लोग उन्हें पढ़ सकते हैं।")],
    [t("What if the handwriting is poor?", "लिखावट ख़राब हो तो?"), t("You read the photo yourself and can zoom in. If a numeral can’t be read, flag it. The question stays pending and never turns into a zero.", "आप फ़ोटो ख़ुद पढ़ते हैं और ज़ूम कर सकते हैं। कोई अंक पढ़ा न जाए तो उसे चिह्नित करें। प्रश्न लंबित रहता है, अपने आप शून्य नहीं होता।")],
    [t("Does it work in Hindi?", "क्या यह हिन्दी में चलता है?"), t("Yes. The screens are in English and Hindi. Questions, marking schemes and feedback can be in either, or both.", "हाँ। स्क्रीन अंग्रेज़ी और हिन्दी में हैं। प्रश्न, अंक योजना और टिप्पणी दोनों में से किसी भी भाषा में हो सकते हैं।")],
    [t("Do I need an AI key?", "क्या AI key चाहिए?"), t("Not for marking by hand. For suggested marks you paste your own Google Gemini key, which stays in your browser tab.", "हाथ से जाँचने के लिए नहीं। सुझाए गए अंकों के लिए आप अपनी Google Gemini key डालते हैं, जो आपके ब्राउज़र टैब में ही रहती है।")],
    [t("Can I change a mark later?", "क्या बाद में अंक बदल सकते हैं?"), t("Yes. Reopen the paper with a reason. The earlier approval is kept in the record and marked as replaced.", "हाँ। कारण लिखकर कॉपी फिर खोलें। पुरानी स्वीकृति रिकॉर्ड में रहती है और उस पर ‘बदली गई’ लिखा होता है।")],
    [t("How do I delete my data?", "मेरा डेटा कैसे हटेगा?"), t("Delete one paper, one exam or your whole account from inside the app. Deleting removes the page photos too.", "ऐप के अंदर से एक कॉपी, एक परीक्षा या पूरा खाता हटाएँ। पन्नों की फ़ोटो भी हट जाती हैं।")],
    [t("What does it cost?", "इसका ख़र्च कितना है?"), t("The sample needs no account and no payment. The app is free while charging is off. If that changes, your plan page shows the price first, and marking and exporting papers you already scanned stays open.", "नमूने के लिए न खाता चाहिए न भुगतान। शुल्क बंद रहने तक ऐप मुफ़्त है। ऐसा बदले तो दाम पहले आपके प्लान पन्ने पर दिखेगा, और पहले स्कैन की हुई कॉपियाँ जाँचना और निकालना खुला रहेगा।")],
  ];
  return (
    <>
      <section className="wrap grid items-center gap-8 pb-16 pt-8 sm:pt-14 lg:grid-cols-[1fr_1.05fr] lg:gap-16 lg:pb-24 lg:pt-20">
        <div>
          <h1 className="text-[clamp(2.25rem,1.35rem+4.2vw,4.5rem)]">{t("Check papers. Keep the final say.", "कॉपियाँ जाँचें। आख़िरी फ़ैसला आपका।")}</h1>
          <p className="mt-4 max-w-[34rem] text-lg text-soft sm:mt-6 sm:text-xl">{t("Photograph an answer sheet and its question paper. Get suggested marks for each step, then correct and confirm them. It needs your own Gemini key, but no account.", "उत्तर पुस्तिका और प्रश्न पत्र की फ़ोटो लें। हर चरण के सुझाए गए अंक पाएँ, फिर उन्हें सुधारकर पक्का करें। आपकी अपनी Gemini key चाहिए, पर खाता नहीं।")}</p>
          <div className="mt-6 flex flex-wrap gap-3 sm:mt-8">
            <Link href="/check" className="btn btn-primary">{t("Check a paper", "कॉपी जाँचें")}</Link>
            <Link href="/demo" className="btn btn-line">{t("Try a sample paper", "नमूना कॉपी जाँचें")}</Link>
            {user && <Link href="/app" className="btn btn-line">{t("Open app", "ऐप खोलें")}</Link>}
          </div>
        </div>
        <HeroPaper />
      </section>
      <Story />
      <TryIt />

      <section aria-labelledby="modes" className="wrap py-20 lg:py-28">
        <h2 id="modes" className={h2}>{t("With suggestions, or by hand", "सुझावों के साथ, या हाथ से")}</h2>
        <div className="mt-8 grid gap-x-16 gap-y-10 lg:grid-cols-2">
          <div className="border-t-2 border-ink pt-5">
            <h3 className="text-2xl">{t("Suggested marks", "सुझाए गए अंक")}</h3>
            <p className="mt-1 font-semibold text-action">{t("Open for trial, with test papers only", "आज़माने के लिए खुला, केवल जाँच वाली कॉपियों पर")}</p>
            <p className="mt-3 max-w-xl text-soft">{t("Photograph a paper and its question paper. Google Gemini reads the handwriting and suggests marks step by step, with the line it relied on. You correct and confirm every question. It needs your own Gemini key and no account.", "कॉपी और प्रश्न पत्र की फ़ोटो लें। Google Gemini लिखावट पढ़कर हर चरण के अंक सुझाता है और वह पंक्ति दिखाता है जिस पर सुझाव टिका है। हर प्रश्न आप सुधारकर पक्का करते हैं। इसके लिए आपकी अपनी Gemini key चाहिए, खाता नहीं।")}</p>
          </div>
          <div className="border-t-2 border-ink pt-5">
            <h3 className="text-2xl">{t("Manual marking", "हाथ से जाँच")}</h3>
            <p className="mt-1 font-semibold text-action">{accounts ? t("Available now, with an account", "खाते के साथ अभी उपलब्ध") : t("Needs an account. Sign-in is not open yet", "खाता चाहिए। साइन इन अभी शुरू नहीं हुआ है")}</p>
            <p className="mt-3 max-w-xl text-soft">{t("Scan pages, mark each row of your scheme, approve the paper and export the register. The app adds up the marks, applies either/or rules and holds back any paper with an open question.", "पन्ने स्कैन करें, योजना की हर पंक्ति पर अंक दें, कॉपी स्वीकृत करें और रजिस्टर निकालें। ऐप जोड़ करता है, ‘अथवा’ के नियम लगाता है और अधूरे प्रश्न वाली कॉपी रोक लेता है।")}</p>
          </div>
        </div>
        <p className="mt-10 max-w-3xl text-lg">{t("Papers in your account go only to the CheckerSathi server, never to an AI service. In the AI trial, photos go from your browser straight to Google and are not saved here.", "आपके खाते की कॉपियाँ केवल CheckerSathi सर्वर पर जाती हैं, किसी AI सेवा को नहीं। AI वाले ट्रायल में फ़ोटो आपके ब्राउज़र से सीधे Google को जाती हैं और यहाँ सहेजी नहीं जातीं।")} <Link href="/privacy" className="link">{t("Read the privacy page", "गोपनीयता पन्ना पढ़ें")}</Link></p>
      </section>

      <section aria-labelledby="register" className="border-y border-line">
        <div className="wrap grid gap-10 py-20 lg:grid-cols-[1fr_1.3fr] lg:gap-16">
          <div>
            <h2 id="register" className={h2}>{t("A list that shows what is missing", "सूची जो दिखाए कि क्या बाकी है")}</h2>
            <p className="mt-4 text-lg text-soft">{t("Checking a whole pile? An account keeps every paper in one list. A paper that needs a rescan has no mark until you give one, and it never counts as zero. Sample list shown.", "पूरा ढेर जाँचना है? खाते में हर कॉपी एक सूची में रहती है। जिस कॉपी को दोबारा स्कैन करना है, उसमें अंक आपके देने पर ही आते हैं, वह शून्य नहीं गिनी जाती। यह नमूना सूची है।")}</p>
          </div>
          <table className="w-full self-start text-left">
            <caption className="sr-only">{t("Sample list", "नमूना सूची")}</caption>
            <thead><tr className="border-b-2 border-ink"><th className="py-3 pr-4">{t("Paper", "कॉपी")}</th><th className="py-3 pr-4">{t("Marks", "अंक")}</th><th className="py-3">{t("Status", "स्थिति")}</th></tr></thead>
            <tbody className="tabular-nums">
              {([["1", "9/10", "approved"], ["2", "–", "rescan"], ["3", "–", "review"]] as const).map(([r, m, s]) => (
                <tr key={r} className="border-b border-line"><th scope="row" className="py-3 pr-4 font-semibold">{r}</th><td className="py-3 pr-4">{m}</td><td className="py-3"><StatusChip status={s} /></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="faq" className="wrap py-20 lg:py-28">
        <h2 id="faq" className={h2}>{t("Common questions", "आम सवाल")}</h2>
        <div className="mt-8 max-w-3xl divide-y divide-line border-y border-line">
          {faq.map(([q, a]) => <details key={q} className="group py-1"><summary className="flex min-h-14 items-center justify-between gap-4 text-lg font-semibold marker:content-none">{q}<span aria-hidden className="text-2xl text-action transition-transform group-open:rotate-45">+</span></summary><p className="pb-5 pr-8 text-soft">{a}</p></details>)}
        </div>
      </section>

      <section className="wrap pb-24">
        <div className="flex flex-wrap items-center justify-between gap-6 border-t-2 border-ink pt-8">
          <h2 className="max-w-xl text-[clamp(1.6rem,1.2rem+1.6vw,2.4rem)]">{t("Start with one paper from the pile.", "ढेर में से एक कॉपी से शुरू करें।")}</h2>
          <Link href="/check" className="btn btn-primary">{t("Check my first paper", "मेरी पहली कॉपी जाँचें")}</Link>
        </div>
      </section>
    </>
  );
}
