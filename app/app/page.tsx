import { Camera, PencilLine } from "lucide-react";
import Link from "next/link";
import { Progress } from "@/components/app/progress";
import { myPlan } from "@/lib/admin";
import { getT, requireSpace } from "@/lib/server";
import { listClasses, listExams, reviewQueue } from "@/lib/service";

export default async function Home() {
  const t = await getT();
  const u = await requireSpace();
  const [exams, queue, plan, classes] = await Promise.all([listExams(u.p), reviewQueue(u.p), myPlan(u.id), listClasses(u.p)]);
  const left = plan.until ? Math.ceil((+plan.until - +new Date()) / 86400_000) : null;
  const school = u.space.kind === "school";
  const active = exams.find((e) => e.teach && e.published_version && e.counts.approved + e.counts.absent + e.counts.exempt < e.counts.total) ?? exams.find((e) => e.published_version);
  const mineOrPrivate = !school || exams.some((e) => e.teach);
  const drafts = queue.filter((a) => a.teach && a.status === "draft");
  const hello = u.name ? t(`Hello, ${u.name}.`, `नमस्ते, ${u.name}।`) : t("Hello.", "नमस्ते।");
  if (!exams.length && school) return (
    <div className="max-w-xl">
      <h1 className="text-3xl">{hello}</h1>
      <p className="mt-3 text-lg text-soft">{classes.some((c) => c.teach) ? t("Your classes here have no exams yet.", "यहाँ आपकी कक्षाओं में अभी कोई परीक्षा नहीं है।") : t("There are no papers for you to mark here. Papers appear once the school gives you a class or a department.", "यहाँ आपके जाँचने के लिए कोई कॉपी नहीं है। स्कूल आपको कक्षा या विभाग देगा, तब कॉपियाँ दिखेंगी।")}</p>
      <div className="mt-6 flex flex-wrap gap-3">{classes.some((c) => c.teach) && <Link href="/app/exams/new" className="btn btn-primary">{t("New exam", "नई परीक्षा")}</Link>}<Link href="/app/school" className="btn btn-line">{t("Open the school page", "स्कूल का पन्ना खोलें")}</Link></div>
    </div>
  );
  if (!exams.length) return (
    <div className="max-w-xl">
      <h1 className="text-3xl">{hello}</h1>
      <p className="mt-3 text-lg text-soft">{t("Start your first exam. Type the marks for each question, then scan the papers.", "पहली परीक्षा शुरू करें। हर प्रश्न के अंक लिखें, फिर कॉपियाँ स्कैन करें।")}</p>
      <div className="mt-6 flex flex-wrap gap-3"><Link href="/app/exams/new" className="btn btn-primary">{t("Start your first exam", "पहली परीक्षा शुरू करें")}</Link><Link href="/demo" className="btn btn-line">{t("Try the sample paper", "नमूना कॉपी देखें")}</Link></div>
    </div>
  );
  const toMark = active ? queue.filter((a) => a.teach && a.exam_id === active.id && a.status === "review") : [];
  const canScan = active?.teach && active.counts.unscanned > 0;
  return (
    <div className="grid gap-8">
      <h1 className="text-3xl">{hello}</h1>
      {mineOrPrivate && left !== null && left <= 3 && <Link href="/app/settings/plan" className="flex min-h-12 items-center justify-between gap-3 rounded-ctl bg-amber/60 px-4 py-3 font-semibold hover:bg-amber"><span>{left <= 0 ? t("Your plan has ended. See how to scan more.", "आपका प्लान ख़त्म हो गया। आगे स्कैन करने का तरीका देखें।") : left === 1 ? t("Less than a day of access left", "एक दिन से कम बचा है") : t(`Access ends in ${left} days`, `${left} दिन में सुविधा ख़त्म होगी`)}</span><span aria-hidden>→</span></Link>}
      {drafts.length > 0 && <Link href={`/app/scripts/${drafts[0].id}/pages`} className="flex min-h-12 items-center justify-between gap-3 rounded-ctl bg-amber/60 px-4 py-3 font-semibold hover:bg-amber"><span>{t(`Finish the pages for roll ${drafts[0].roll}`, `रोल ${drafts[0].roll} के पन्ने पूरे करें`)}{drafts.length > 1 && t(` and ${drafts.length - 1} more`, ` और ${drafts.length - 1} अन्य`)}</span><span aria-hidden>→</span></Link>}
      {active ? (
        <section aria-labelledby="active" className="panel p-5 sm:p-7">
          <h2 id="active" className="text-2xl [overflow-wrap:anywhere]"><Link className="hover:underline" href={`/app/exams/${active.id}`}>{active.title}</Link></h2>
          <p className="mb-5 mt-1 text-soft">{active.class_name}{active.subject && `, ${active.subject}`}</p>
          <Progress c={active.counts} examId={active.id} />
          <div className="mt-5 grid gap-3 sm:flex">
            {canScan && <Link href={`/app/exams/${active.id}/scan`} className="btn btn-primary"><Camera size={20} aria-hidden />{t("Scan next paper", "अगली कॉपी स्कैन करें")}</Link>}
            {toMark.length > 0 && <Link href={`/app/scripts/${toMark[0].id}`} className={`btn ${canScan ? "btn-lime" : "btn-primary"}`}><PencilLine size={20} aria-hidden />{toMark.length === 1 ? t("Mark 1 paper", "1 कॉपी जाँचें") : t(`Mark ${toMark.length} papers`, `${toMark.length} कॉपियाँ जाँचें`)}</Link>}
            {!canScan && !toMark.length && <Link href={`/app/exams/${active.id}/register`} className="btn btn-primary">{t("Open the register", "रजिस्टर खोलें")}</Link>}
          </div>
        </section>
      ) : <section className="panel p-5"><h2 className="text-2xl">{exams[0].title}</h2><p className="my-3 text-soft">{t("The marking scheme is not published yet.", "अंक योजना अभी प्रकाशित नहीं हुई है।")}</p>{exams[0].teach && <Link href={`/app/exams/${exams[0].id}/setup`} className="btn btn-primary">{t("Finish the scheme", "योजना पूरी करें")}</Link>}</section>}
      {exams.length > 1 && <section aria-labelledby="recent"><h2 id="recent" className="mb-2 text-xl">{t("Other exams", "अन्य परीक्षाएँ")}</h2>
        <ul className="divide-y divide-line border-y border-line">{exams.filter((e) => e.id !== (active ?? exams[0]).id).slice(0, 4).map((e) => <li key={e.id}><Link href={`/app/exams/${e.id}`} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:bg-sage"><span className="min-w-0"><strong className="block truncate">{e.title}</strong><span className="text-[.95rem] text-soft">{e.class_name}</span></span><span className="shrink-0 tabular-nums">{e.published_version ? `${e.counts.approved}/${e.counts.total}` : t("Draft", "मसौदा")}</span></Link></li>)}</ul></section>}
    </div>
  );
}
