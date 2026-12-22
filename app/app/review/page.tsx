import Link from "next/link";
import { PageHead, StatusChip } from "@/components/ui";
import { getT, requireSpace } from "@/lib/server";
import { reviewQueue, type Status } from "@/lib/service";
export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const t = await getT();
  const u = await requireSpace();
  const all = await reviewQueue(u.p);
  const reader = all.some((a) => !a.teach);
  const asked = (await searchParams).status;
  const f = (["review", "rescan", "draft"] as Status[]).find((s) => s === asked);
  const list = all.filter((a) => !f || a.status === f);
  const tabs = [[undefined, t("All", "सभी")], ["review", t("To mark", "जाँचनी है")], ["rescan", t("Needs rescan", "दोबारा स्कैन")], ["draft", t("Pages not finished", "पन्ने अधूरे")]] as const;
  return <><PageHead title={reader ? t("Papers in progress", "जिन कॉपियों पर काम बाकी है") : t("Papers waiting for you", "आपके इंतज़ार में कॉपियाँ")} />
    <div className="mb-5 flex flex-wrap gap-2">{tabs.map(([k, label]) => <Link key={label} href={k ? `/app/review?status=${k}` : "/app/review"} aria-current={f === k ? "true" : undefined} className={`inline-flex min-h-11 items-center rounded-full border px-4 font-semibold ${f === k ? "border-forest bg-forest text-white" : "border-control"}`}>{label} {k ? all.filter((a) => a.status === k).length : all.length}</Link>)}</div>
    {list.length ? <ul className="divide-y divide-line border-y border-line">{list.map((a) => <li key={a.id}><Link href={a.status === "review" || !a.teach ? `/app/scripts/${a.id}` : `/app/scripts/${a.id}/pages`} className="flex min-h-16 flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 hover:bg-sage">
      <span className="min-w-0"><strong className="text-lg">{t("Roll", "रोल")} {a.roll}</strong>{a.name && <span className="ml-2">{a.name}</span>}<span className="block text-soft">{a.class_name}, {a.title}{a.rescan_note && `. ${a.rescan_note}`}</span></span>
      <span className="flex items-center gap-3">{a.status === "review" && <span className="tabular-nums text-soft">{t(`${a.done} of ${a.questions} confirmed`, `${a.questions} में से ${a.done} पक्के`)}</span>}<StatusChip status={a.status} /></span></Link></li>)}</ul>
      : <p className="text-soft">{t("Nothing is waiting.", "कुछ बाकी नहीं है।")}</p>}</>;
}
