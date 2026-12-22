import { AccessChip, GrantPlan, Subs } from "@/components/app/admin";
import { Notice, PageHead } from "@/components/ui";
import { adminClient } from "@/lib/admin";
import { getLocale, getT, or404, requireAdmin } from "@/lib/server";
import { fmtDay } from "@/lib/util";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [t, l, u] = [await getT(), await getLocale(), await requireAdmin()];
  const { client: c, subs, plans, billing } = await or404(adminClient(u, (await params).id));
  const facts = [[t("Joined", "जुड़े"), fmtDay(c.created_at, l)], [t("Last sign-in", "पिछला साइन इन"), c.last_sign_in ? fmtDay(c.last_sign_in, l, true) : t("Not signed in now", "अभी साइन इन नहीं")], [t("Exams", "परीक्षाएँ"), c.exams], [t("Papers scanned", "स्कैन कॉपियाँ"), c.papers], ...(c.schools ? [[t("Schools", "स्कूल"), c.schools]] : [])];
  return <div className="max-w-3xl">
    <PageHead title={c.name || c.email} sub={c.name && c.email} back={{ href: "/admin", label: t("Clients", "ग्राहक") }}><AccessChip until={c.until} paid={c.paid_until} /></PageHead>
    <dl className="mb-8 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 sm:grid-cols-4">{facts.map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>
    <p className="mb-8 text-soft">{t("Pupils’ papers and marks are private to the teacher. You can’t open them from here.", "विद्यार्थियों की कॉपियाँ और अंक शिक्षक के निजी हैं। यहाँ से नहीं खुलेंगे।")}</p>
    <section className="mb-10 grid gap-4"><h2 className="text-xl">{t("Add a plan", "प्लान जोड़ें")}</h2>
      {!billing.charging_since && <Notice tone="warn">{t("Charging is off, so this client already has full access. A plan added now starts running today.", "शुल्क बंद है, इसलिए ग्राहक के पास पूरी पहुँच है। अभी जोड़ा प्लान आज से ही चलने लगेगा।")}</Notice>}
      <GrantPlan client={c.id} plans={plans.filter((p) => p.active)} /></section>
    <section><h2 className="mb-2 text-xl">{t("Plans so far", "अब तक के प्लान")}</h2><Subs client={c.id} subs={subs} plans={plans} /></section>
  </div>;
}
