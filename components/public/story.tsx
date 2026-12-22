"use client";
import { Check, HelpCircle, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/sheet";
import { useT } from "@/lib/i18n";

function useRows() {
  const t = useT();
  return [
    { id: "isolate", text: t("Isolates 2x", "2x को अलग किया"), why: t("Subtracts 3 from both sides.", "दोनों ओर से 3 घटाया।") },
    { id: "simplify", text: t("Simplifies to 2x = 8", "सरल करके 2x = 8"), why: t("11 − 3 is 8.", "11 − 3 = 8 सही है।") },
    { id: "result", text: t("Final value x = 4", "अंतिम मान x = 4"), why: "" },
  ];
}
export function Rubric({ upto = 3, last = "5" }: { upto?: number; last?: "4" | "5" }) {
  const t = useT();
  const rows = useRows();
  const ok = last === "4";
  const got = Math.min(upto, 2) + (upto >= 3 && ok ? 1 : 0);
  return (
    <div>
      <ul className="divide-y divide-line">
        {rows.map((r, i) => {
          const shown = i < upto;
          const earned = i < 2 || ok;
          return (
            <li key={r.id} className={`flex items-start gap-3 py-3 transition-opacity duration-200 ${shown ? "" : "opacity-75"}`}>
              <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${!shown ? "border border-control" : earned ? "bg-lime" : "bg-amber"}`} aria-hidden>
                {shown && (earned ? <Check size={15} /> : <HelpCircle size={15} />)}</span>
              <span className="min-w-0 flex-1"><span className="font-semibold">{r.text}</span>
                {shown && <span className="block text-[.95rem] text-soft">{i < 2 ? r.why : ok ? t("8 ÷ 2 is 4.", "8 ÷ 2 = 4 सही है।") : t("The paper says x = 5. 8 ÷ 2 is 4.", "कॉपी में x = 5 है। 8 ÷ 2 = 4 होता है।")}</span>}</span>
              <span className="tabular-nums font-semibold">{shown ? (earned ? 1 : 0) : "–"}/1</span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 flex items-center justify-between border-t-2 border-ink pt-3 text-lg font-semibold" aria-live="polite">
        <span>Q3 {upto >= 3 && !ok && <span className="ml-2 rounded-full bg-amber px-3 py-0.5 text-[.95rem]">{t("Partial", "आंशिक")}</span>}</span>
        <span className="tabular-nums">{upto >= 3 ? got : "–"}/3</span>
      </p>
    </div>
  );
}

/** Hero: the real Q3 crop. Tap the last line to see the criterion behind it. */
export function HeroPaper() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <Sheet q={["Q3"]} tones={["ok", "ok", "ask"]} className="text-[clamp(1.15rem,.8rem+1.3vw,1.7rem)]" onTapLast={() => setOpen(!open)} tapLabel={t("Show why this line did not earn a mark", "देखें इस पंक्ति को अंक क्यों नहीं मिला")} />
      <div className="panel relative mx-3 -mt-5 p-4 sm:mx-8" aria-live="polite">
        <p className="flex items-center justify-between font-semibold"><span>Q3 <span className="ml-1 rounded-full bg-amber px-2.5 py-0.5 text-[.95rem]">{t("Partial", "आंशिक")}</span></span><span className="tabular-nums text-xl">2/3</span></p>
        <p className="mt-1 text-soft">{open ? t("Row 3 of the scheme asks for x = 4. The working is right up to 2x = 8.", "योजना की तीसरी पंक्ति में x = 4 चाहिए। 2x = 8 तक हल सही है।") : t("Tap the amber line to see why.", "कारण देखने के लिए पीली पंक्ति छुएँ।")}</p>
      </div>
    </div>
  );
}

export function Story() {
  const t = useT();
  const [step, setStep] = useState(0);
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) setStep(Number((e.target as HTMLElement).dataset.i)); }, { rootMargin: "-45% 0px -45% 0px" });
    refs.current.forEach((r) => r && io.observe(r));
    return () => io.disconnect();
  }, []);
  const steps = [
    { h: t("The paper comes in", "कॉपी आती है"), p: t("You photograph a handwritten answer. The original photo is kept as it is. Nothing is redrawn or corrected.", "आप हाथ से लिखे उत्तर की फ़ोटो लेते हैं। मूल फ़ोटो जैसी है वैसी ही रहती है। कुछ भी बदला या सुधारा नहीं जाता।") },
    { h: t("The first step earns a mark", "पहले चरण पर अंक मिलता है"), p: t("Your scheme gives 1 mark for isolating 2x. The line is there, so you give it.", "आपकी योजना में 2x को अलग करने का 1 अंक है। पंक्ति मौजूद है, इसलिए आप अंक देते हैं।") },
    { h: t("So does the second", "दूसरे पर भी"), p: t("11 − 3 is 8. A wrong final answer later does not take this mark away.", "11 − 3 = 8 है। बाद में अंतिम उत्तर ग़लत होने से यह अंक नहीं कटता।") },
    { h: t("The last line needs you", "आख़िरी पंक्ति पर निर्णय आपका"), p: t("The scheme asks for x = 4 and the paper says 5. You decide it is 0 of 1. The result shows 2/3, with the reason attached.", "योजना में x = 4 है और कॉपी में 5। आप 1 में से 0 तय करते हैं। परिणाम में कारण के साथ 2/3 दिखता है।") },
  ];
  const tones = [step >= 1 ? "ok" : null, step >= 2 ? "ok" : null, step >= 3 ? "ask" : null] as const;
  const visual = (n: number) => (
    <div className="grid gap-4">
      <Sheet q={["Q3"]} tones={[n >= 1 ? "ok" : null, n >= 2 ? "ok" : null, n >= 3 ? "ask" : null]} className="text-[1.15rem] sm:text-[1.35rem]" />
      <Rubric upto={n} />
    </div>
  );
  return (
    <section aria-labelledby="story" className="wrap py-20 lg:py-28">
      <h2 id="story" className="max-w-3xl text-[clamp(2rem,1.4rem+2.4vw,3.4rem)]">{t("Where did the third mark go?", "तीसरा अंक कहाँ गया?")}</h2>
      <div className="mt-10 lg:grid lg:grid-cols-[1.1fr_1fr] lg:gap-16">
        <div className="hidden lg:block">
          <div className="sticky top-24" aria-hidden="true">
            <Sheet q={["Q3"]} tones={[...tones]} className="text-[1.6rem]" />
            <div className="mt-6"><Rubric upto={step} /></div>
          </div>
        </div>
        <ol className="grid gap-16 lg:gap-0">
          {steps.map((s, i) => (
            <li key={s.h} data-i={i} ref={(n) => { refs.current[i] = n; }} className={`transition-opacity duration-200 lg:flex lg:min-h-[62vh] lg:flex-col lg:justify-center ${step === i ? "" : "lg:opacity-75"}`}>
              <h3 className="text-2xl lg:text-3xl">{s.h}</h3>
              <p className="mt-3 max-w-[34rem] text-lg text-soft">{s.p}</p>
              <div className="mt-5 lg:hidden">{visual(i)}</div>
            </li>
          ))}
        </ol>
      </div>
      <button type="button" className="btn btn-quiet mt-8" onClick={() => document.getElementById("story")!.scrollIntoView({ behavior: "smooth" })}><RotateCcw size={18} aria-hidden />{t("Replay from the start", "शुरू से देखें")}</button>
    </section>
  );
}

export function TryIt() {
  const t = useT();
  const [last, setLast] = useState<"4" | "5">("5");
  return (
    <section aria-labelledby="try" className="border-y border-line bg-sage">
      <div className="wrap grid items-center gap-10 py-20 lg:grid-cols-2 lg:gap-16">
        <div>
          <h2 id="try" className="text-[clamp(1.8rem,1.3rem+2vw,2.9rem)]">{t("Change one numeral. Watch the mark move.", "एक अंक बदलें। नंबर बदलता देखें।")}</h2>
          <p className="mt-4 max-w-xl text-lg text-soft">{t("This is a made-up answer, so you can edit it here. On a real paper the student’s writing is never changed.", "यह बनाया हुआ उत्तर है, इसलिए आप इसे यहाँ बदल सकते हैं। असली कॉपी में विद्यार्थी की लिखावट कभी नहीं बदलती।")}</p>
          <fieldset className="mt-6">
            <legend className="mb-2 font-semibold">{t("Last line reads", "आख़िरी पंक्ति में लिखा है")}</legend>
            <div className="flex gap-3">
              {(["5", "4"] as const).map((v) => (
                <label key={v} className={`btn min-w-28 border-forest font-hand text-xl has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-action ${last === v ? "bg-forest text-white" : "bg-surface"}`}>
                  <input type="radio" name="last" className="sr-only" checked={last === v} onChange={() => setLast(v)} />x = {v}
                </label>
              ))}
            </div>
          </fieldset>
          <Link href="/demo" className="link mt-8 inline-flex min-h-11 items-center">{t("Mark the whole sample paper", "पूरी नमूना कॉपी जाँचें")}</Link>
        </div>
        <div className="grid gap-5"><Sheet q={["Q3"]} last={last} tones={["ok", "ok", last === "4" ? "ok" : "ask"]} className="text-[1.25rem] sm:text-[1.5rem]" /><Rubric last={last} /></div>
      </div>
    </section>
  );
}
