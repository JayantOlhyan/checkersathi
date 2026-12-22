import { PageHead } from "@/components/ui";
import { getT, requireUser } from "@/lib/server";
export default async function Page() {
  const t = await getT();
  await requireUser();
  const off = t("Not available yet", "अभी उपलब्ध नहीं");
  const rows = [
    [t("Manual", "हाथ से"), t("In use", "चालू"), t("You mark every question. No provider, no key, no charge.", "हर प्रश्न आप जाँचते हैं। न कोई सेवा, न key, न शुल्क।")],
    [t("School connection", "स्कूल कनेक्शन"), off, t("Your school would pay a provider directly and set the limit.", "स्कूल सीधे सेवा को भुगतान करेगा और सीमा तय करेगा।")],
    [t("My API key", "मेरी API key"), off, t("You would pay the provider directly. A ChatGPT, Claude or Gemini subscription is not an API key.", "आप सीधे सेवा को भुगतान करेंगे। ChatGPT, Claude या Gemini की सदस्यता API key नहीं होती।")],
    [t("External assistant (MCP)", "बाहरी सहायक (MCP)"), off, t("Would only be able to suggest draft marks, never approve.", "केवल मसौदा अंक सुझा सकेगा, स्वीकृत कभी नहीं कर सकेगा।")],
  ];
  return <div className="max-w-3xl"><PageHead title={t("AI connections", "AI कनेक्शन")} sub={t("Nothing is connected. Your papers are not sent to any AI service.", "कुछ भी जुड़ा नहीं है। आपकी कॉपियाँ किसी AI सेवा को नहीं जातीं।")} back={{ href: "/app/more", label: t("More", "और") }} />
    <ul className="divide-y divide-line border-y border-line">{rows.map(([h, s, p], i) => <li key={h} className="py-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-xl">{h}</h2><span className={`rounded-full px-3 py-1 font-semibold ${i ? "bg-[#eeeee2]" : "bg-lime"}`}>{s}</span></div><p className="mt-1 text-soft">{p}</p></li>)}</ul></div>;
}
