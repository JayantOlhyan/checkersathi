import { BillingForm, PlanForm } from "@/components/app/admin";
import { PageHead } from "@/components/ui";
import { adminPlans } from "@/lib/admin";
import { getT, requireAdmin } from "@/lib/server";
export default async function Page() {
  const [t, u] = [await getT(), await requireAdmin()];
  const { plans, billing } = await adminPlans(u);
  return <div className="max-w-3xl"><PageHead title={t("Plans and charging", "प्लान और शुल्क")} sub={t("Payments are taken outside the app and recorded here by you.", "भुगतान ऐप के बाहर होता है और आप उसे यहाँ दर्ज करते हैं।")} />
    <div className="grid gap-4">{plans.map((p) => <PlanForm key={p.id} plan={p} />)}</div>
    <h2 className="mb-4 mt-10 text-2xl">{t("Charging", "शुल्क")}</h2><BillingForm charging={!!billing.charging_since} trial={billing.trial_days} how={billing.how_to_pay} /></div>;
}
