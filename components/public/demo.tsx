"use client";
import { Check, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Marks, QuestionState } from "@/components/marks";
import { Sheet, type SampleQ } from "@/components/sheet";
import { Notice, StatusChip } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { SAMPLE_SCHEME, sampleDecisions } from "@/lib/sample";
import { score, type Decision } from "@/lib/scoring";

const initial = (): Record<string, Decision> => ({ ...sampleDecisions(), Q3: { ...sampleDecisions().Q3, confirmed: false } });

export function Demo() {
  const t = useT();
  const [d, setD] = useState(initial);
  const [last, setLast] = useState<"4" | "5">("5");
  const [at, setAt] = useState<SampleQ>("Q3");
  const [approved, setApproved] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const s = SAMPLE_SCHEME;
  const q = s.questions.find((x) => x.id === at)!;
  const r = score(s, d);
  const set = (id: string, v: Decision) => { setD({ ...d, [id]: v }); setApproved(false); };
  const ready = d[at].blank || q.criteria.every((c) => d[at].marks[c.id] !== undefined && d[at].marks[c.id] !== null);
  const next = s.questions.find((x) => x.id !== at && !d[x.id].confirmed);

  return (
    <div className="wrap py-8 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="text-[clamp(1.8rem,1.3rem+2vw,2.75rem)]">{t("Mark roll 07’s paper", "रोल 07 की कॉपी जाँचें")}</h1>
          <p className="mt-2 text-soft">{t("A made-up Class 8 algebra paper. Q3 is waiting for you. Nothing here is saved or sent anywhere.", "यह कक्षा 8 की बनाई हुई बीजगणित कॉपी है। Q3 पर आपका निर्णय बाकी है। यहाँ कुछ भी सहेजा या भेजा नहीं जाता।")}</p>
        </div>
        <button type="button" className="btn btn-line" onClick={() => { setD(initial()); setLast("5"); setAt("Q3"); setApproved(false); }}><RotateCcw size={18} aria-hidden />{t("Reset", "फिर से शुरू")}</button>
      </div>

      <nav aria-label={t("Questions", "प्रश्न")} className="mt-6 flex gap-2 overflow-x-auto p-1">
        {s.questions.map((x) => (
          <button key={x.id} type="button" aria-current={at === x.id ? "true" : undefined} onClick={() => setAt(x.id as SampleQ)}
            className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold ${at === x.id ? "border-forest bg-forest text-white" : "border-control bg-surface"}`}>
            {x.label}{d[x.id].confirmed ? <Check size={16} aria-label={t("confirmed", "पक्का")} /> : <span className="size-2.5 rounded-full bg-amber" role="img" aria-label={t("pending", "लंबित")} />}
          </button>
        ))}
      </nav>

      <div className="mt-5 grid gap-6 lg:grid-cols-[55fr_45fr] lg:gap-10">
        <div className="lg:sticky lg:top-24 lg:self-start">
          {at === "Q4B"
            ? <Notice>{t("Roll 07 chose Q4 A, so there is no answer to Q4 B. That is why it is marked not attempted.", "रोल 07 ने Q4 A चुना, इसलिए Q4 B का उत्तर नहीं है। इसीलिए यहाँ ‘नहीं किया’ है।")}</Notice>
            : <Sheet q={[at]} last={last} header tones={at === "Q3" ? ["ok", "ok", last === "4" ? "ok" : "ask"] : []} className="text-[1.15rem] sm:text-[1.5rem]" />}
          {at === "Q3" && (
            <p className="mt-4 text-soft">{t("Because this paper is made up, you can change the last line:", "यह कॉपी बनाई हुई है, इसलिए आप आख़िरी पंक्ति बदल सकते हैं:")}{" "}
              <button type="button" className="link min-h-11" onClick={() => {
                const n = last === "5" ? "4" : "5";
                setLast(n); set("Q3", { ...sampleDecisions(n === "4").Q3, confirmed: false });
              }}>{t(`make it x = ${last === "5" ? "4" : "5"}`, `x = ${last === "5" ? "4" : "5"} करें`)}</button></p>
          )}
        </div>
        <section aria-labelledby="dq">
          <h2 id="dq" ref={heading} tabIndex={-1} className="text-2xl outline-none">{q.label}. <span lang="en">{q.text}</span></h2>
          <p className="mb-2 mt-1 text-soft">{t("Answer in the scheme:", "योजना में उत्तर:")} <span lang="en">{q.answer}</span></p>
          <Marks q={q} scale={s.scale} group={s.groups.find((g) => g.id === q.group)} d={d[at]} onChange={(v) => set(at, v)} />
          <div className="mt-5">
            {d[at].confirmed
              ? <p className="flex items-center gap-2 font-semibold"><Check size={20} aria-hidden />{t("Confirmed.", "पक्का हुआ।")} <QuestionState q={q} d={d[at]} /></p>
              : <button type="button" className="btn btn-primary w-full" disabled={!ready || !!d[at].flag} onClick={() => { set(at, { ...d[at], confirmed: true }); if (next) { setAt(next.id as SampleQ); heading.current?.focus(); } }}>{t("Confirm question", "प्रश्न पक्का करें")}</button>}
          </div>

          <div className="mt-8 border-t border-line pt-6">
            <p className="flex items-baseline justify-between font-display text-2xl font-semibold"><span>{t("Total", "कुल")}</span><span className="tabular-nums" aria-live="polite">{r.total ?? r.soFar} / {r.max}</span></p>
            {r.total === null && <p className="mt-1 text-soft">{t(`So far. ${r.unresolved.map((u) => u.label).join(", ")} still needs you.`, `अब तक। ${r.unresolved.map((u) => u.label).join(", ")} पर निर्णय बाकी है।`)}</p>}
            {approved
              ? <div className="mt-4 grid gap-4">
                  <div className="panel flex items-center justify-between p-4"><span className="font-semibold">{t("Roll", "रोल")} 07</span><span className="tabular-nums font-semibold">{r.total}/{r.max}</span><StatusChip status="approved" /></div>
                  <p className="text-soft">{t("This is the row your register would get. Change any mark above and the approval is withdrawn.", "आपके रजिस्टर में यही पंक्ति जाएगी। ऊपर कोई अंक बदलेंगे तो स्वीकृति हट जाएगी।")}</p>
                  <Link href="/sign-up" className="btn btn-primary">{t("Check my first paper", "मेरी पहली कॉपी जाँचें")}</Link>
                </div>
              : <button type="button" className="btn btn-lime mt-4 w-full" disabled={r.total === null} onClick={() => setApproved(true)}>{t("Approve paper", "कॉपी स्वीकृत करें")}</button>}
          </div>
        </section>
      </div>
    </div>
  );
}
