import { Notice, PageHead } from "@/components/ui";
import { myPlan } from "@/lib/admin";
import { getLocale, getT, requireUser } from "@/lib/server";
import { fmtDay, rupees } from "@/lib/util";
export default async function Page() {
  const [t, l, u] = [await getT(), await getLocale(), await requireUser()];
  const p = await myPlan(u.id);
  const until = p.until && fmtDay(p.until, l, true);
  const name = (id: string | null, days: number) => { const x = p.names.find((y) => y.id === id); return x ? (l === "hi" ? x.name_hi : x.name_en) : t(`${days} days`, `${days} दिन`); };
  const say = { free: t("The app is free for everyone right now.", "अभी ऐप सबके लिए मुफ़्त है।"), trial: t(`Your free trial runs until ${until}.`, `आपका मुफ़्त ट्रायल ${until} तक है।`), paid: t(`Your plan runs until ${until}.`, `आपका प्लान ${until} तक है।`), ended: t(`Your access to scanning ended on ${until}.`, `स्कैन की सुविधा ${until} को ख़त्म हो गई।`) }[p.state];
  return <div className="max-w-2xl"><PageHead title={t("Your plan", "आपका प्लान")} back={{ href: "/app/more", label: t("More", "और") }} />
    <Notice tone={p.state === "ended" ? "warn" : "info"}>{say}{p.state === "ended" && ` ${t("Papers already scanned can still be marked, exported and deleted.", "पहले स्कैन की हुई कॉपियाँ अब भी जाँच, निकाल और हटा सकते हैं।")}`}</Notice>
    {p.state !== "free" && p.plans.length > 0 && <section className="mt-8"><h2 className="mb-2 text-xl">{t("Prices", "दाम")}</h2><ul className="divide-y divide-line border-y border-line">{p.plans.map((x) => <li key={x.id} className="flex min-h-14 items-center justify-between font-semibold"><span>{l === "hi" ? x.name_hi : x.name_en}</span><span className="tabular-nums">{rupees(x.price_paise!)}</span></li>)}</ul>
      {p.how_to_pay && <><h2 className="mb-1 mt-6 text-xl">{t("How to pay", "भुगतान कैसे करें")}</h2><p className="whitespace-pre-line [overflow-wrap:anywhere]">{p.how_to_pay}</p><p className="mt-2 text-soft">{t("Payment is not taken inside the app. Your plan starts once it is recorded. New time is added after what you already have.", "भुगतान ऐप के अंदर नहीं होता। दर्ज होते ही प्लान शुरू होता है। नया समय आपके बचे समय के बाद जुड़ता है।")}</p></>}</section>}
    {p.subs.length > 0 && <section className="mt-8"><h2 className="mb-2 text-xl">{t("Your plans so far", "आपके अब तक के प्लान")}</h2><ul className="divide-y divide-line border-y border-line">{p.subs.map((s) => <li key={s.id} className="py-3"><p className="flex justify-between gap-4 font-semibold"><span>{name(s.plan_id, s.days)}{s.cancelled_at && t(", cancelled", ", रद्द")}</span><span className="tabular-nums">{rupees(s.paid_paise)}</span></p><p className="text-[.95rem] text-soft">{t(`${fmtDay(s.starts_at, l)} to ${fmtDay(s.ends_at, l)}`, `${fmtDay(s.starts_at, l)} से ${fmtDay(s.ends_at, l)}`)}</p></li>)}</ul></section>}
  </div>;
}
