import Link from "next/link";
import { AccessChip } from "@/components/app/admin";
import { PageHead } from "@/components/ui";
import { adminOverview, clientQuery } from "@/lib/admin";
import { getLocale, getT, requireAdmin } from "@/lib/server";
import { fmtDay, rupees } from "@/lib/util";

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const [t, l, u] = [await getT(), await getLocale(), await requireAdmin()];
  const f = clientQuery.parse(await searchParams);
  const { totals: n, billing, clients, more } = await adminOverview(u, f);
  const url = (o: Partial<typeof f>) => `/admin?${new URLSearchParams(Object.entries({ ...f, ...o }).map(([k, v]) => [k, String(v)]))}`;
  const facts = [[t("Accounts", "खाते"), n.accounts], [t("On a plan now", "अभी प्लान पर"), n.paying], [t("Papers scanned", "स्कैन कॉपियाँ"), n.papers], [t("Recorded, last 30 days", "दर्ज राशि, पिछले 30 दिन"), rupees(n.paid_30)]];
  const shows = [["all", t("Everyone", "सभी")], ["paying", t("On a plan", "प्लान पर")], ["ended", t("Access ended", "पहुँच ख़त्म")]] as const;
  return <>
    <PageHead title={t("Clients", "ग्राहक")} sub={billing.charging_since ? t(`Charging since ${fmtDay(billing.charging_since, l)}`, `${fmtDay(billing.charging_since, l)} से शुल्क चालू`) : t("Charging is off. Everyone uses the app free.", "शुल्क बंद है। सब मुफ़्त इस्तेमाल कर रहे हैं।")} />
    <dl className="mb-8 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-line py-5 lg:grid-cols-4">{facts.map(([k, v]) => <div key={k}><dt className="text-soft">{k}</dt><dd className="font-display text-2xl font-semibold tabular-nums">{v}</dd></div>)}</dl>
    <form className="mb-4 flex flex-wrap items-end gap-3" role="search">
      <label className="grid min-w-0 flex-1 basis-60 gap-1.5 font-semibold">{t("Find by email or name", "ईमेल या नाम से खोजें")}<input className="field font-normal" type="search" name="q" defaultValue={f.q} maxLength={100} /></label>
      <input type="hidden" name="show" value={f.show} /><button className="btn btn-line">{t("Search", "खोजें")}</button>
    </form>
    <nav aria-label={t("Filter", "छाँटें")} className="mb-4 flex flex-wrap gap-2">{shows.map(([k, label]) => <Link key={k} href={url({ show: k, page: 1 })} aria-current={f.show === k ? "true" : undefined} className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold ${f.show === k ? "border-forest bg-forest text-white" : "border-control"}`}>{label}</Link>)}</nav>
    {clients.length ? <ul className="divide-y divide-line border-y border-line">{clients.map((c) => <li key={c.id}><Link href={`/admin/clients/${c.id}`} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3 hover:bg-sage">
      <span className="min-w-0"><strong className="block [overflow-wrap:anywhere]">{c.name || c.email}</strong><span className="text-[.95rem] text-soft [overflow-wrap:anywhere]">{c.name && `${c.email} · `}{t(`joined ${fmtDay(c.created_at, l)}`, `${fmtDay(c.created_at, l)} को जुड़े`)} · {c.papers === 1 ? t("1 paper", "1 कॉपी") : t(`${c.papers} papers`, `${c.papers} कॉपियाँ`)}</span></span>
      <AccessChip until={c.until} paid={c.paid_until} /></Link></li>)}</ul>
      : <p className="py-6 text-soft">{t("No accounts match.", "कोई खाता नहीं मिला।")}</p>}
    <div className="mt-4 flex gap-3">{f.page > 1 && <Link className="btn btn-line" href={url({ page: f.page - 1 })}>{t("Newer", "नए")}</Link>}{more && <Link className="btn btn-line" href={url({ page: f.page + 1 })}>{t("Older", "पुराने")}</Link>}</div>
  </>;
}
