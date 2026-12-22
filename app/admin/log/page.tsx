import { PageHead } from "@/components/ui";
import { adminLog } from "@/lib/admin";
import { getLocale, getT, requireAdmin } from "@/lib/server";
import { fmtDay, rupees } from "@/lib/util";
export default async function Page() {
  const [t, l, u] = [await getT(), await getLocale(), await requireAdmin()];
  const rows = await adminLog(u);
  const what: Record<string, string> = { "plan.add": t("Added a plan", "प्लान जोड़ा"), "plan.cancel": t("Cancelled a plan", "प्लान रद्द किया"), "plan.edit": t("Edited a plan", "प्लान बदला"), "billing.edit": t("Changed charging", "शुल्क की सेटिंग बदली") };
  const more = (d: Record<string, unknown>) => [d.plan, typeof d.paid_paise === "number" && rupees(d.paid_paise), typeof d.price_paise === "number" && rupees(d.price_paise), "charging" in d && (d.charging ? t("on", "चालू") : t("off", "बंद"))].filter(Boolean).join(", ");
  return <div className="max-w-3xl"><PageHead title={t("Admin log", "एडमिन रिकॉर्ड")} sub={t("The last 200 changes made by admins.", "एडमिन के पिछले 200 बदलाव।")} />
    {rows.length ? <ul className="divide-y divide-line border-y border-line">{rows.map((e) => <li key={e.id} className="py-3"><p className="font-semibold">{what[e.action] ?? e.action}{more(e.detail) && `: ${more(e.detail)}`}</p><p className="text-[.95rem] text-soft [overflow-wrap:anywhere]">{e.target_email && `${e.target_email} · `}{t(`by ${e.actor_email}`, `${e.actor_email} ने`)} · {fmtDay(e.at, l, true)}</p></li>)}</ul> : <p className="text-soft">{t("Nothing yet.", "अभी कुछ नहीं।")}</p>}</div>;
}
