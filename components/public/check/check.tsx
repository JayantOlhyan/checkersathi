"use client";
import { Check as Tick, Download, KeyRound, Printer } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { issueText, question, SchemeEditor, toUnits, UnitInput } from "@/components/app/scheme-editor";
import { Viewer } from "@/components/app/viewer";
import { Marks, QuestionState } from "@/components/marks";
import { Field, Notice, Spinner } from "@/components/ui";
import { changedRows, copyDraft, type Reading, type SchemeDraft, type Suggestion } from "@/lib/ai/contracts";
import { AiError, gemini, GEMINI_MODELS, MAX_INLINE, type Usage } from "@/lib/ai/gemini";
import { toCsv } from "@/lib/export";
import { forSending, type Local } from "@/lib/images";
import { useLocale, useT } from "@/lib/i18n";
import type { T } from "@/lib/locale";
import { SAMPLE_SCHEME } from "@/lib/sample";
import { checkScheme, fmt, schemeMax, type Scheme } from "@/lib/scheme";
import { emptyDecision, questionUnits, score, type Decision } from "@/lib/scoring";
import { samplePage } from "./sample";
import { Shots } from "./shots";
import { SuggestionPanel } from "./suggestion";

type Step = "start" | "scheme" | "mark";
type Busy = null | "paper" | "reading" | "marking";
type ReadResult = Reading & { untraced: number };
const LIMIT = { sheet: 8, paper: 6, key: 4 };
const KEY_PAGE = "https://aistudio.google.com/apikey", TERMS = "https://ai.google.dev/gemini-api/terms", LIMITS = "https://aistudio.google.com/rate-limit";

function aiText(e: unknown, t: T) {
  const c = e instanceof AiError ? e.code : "network";
  const after = e instanceof AiError && e.retryAfter;
  return {
    bad_key: t("Google did not accept this key. Copy it again from Google AI Studio.", "Google ने यह key नहीं मानी। Google AI Studio से दोबारा कॉपी करें।"),
    forbidden: t("This key is not allowed to use the Gemini API. Check its restrictions in Google AI Studio.", "इस key को Gemini API की अनुमति नहीं है। Google AI Studio में इसकी पाबंदियाँ देखें।"),
    region: t("Google does not offer the Gemini API where you are.", "आपकी जगह पर Google, Gemini API नहीं देता।"),
    model: t("Google no longer offers this model. Choose the other one.", "Google अब यह मॉडल नहीं देता। दूसरा चुनें।"),
    quota: t(`Your key has reached Google’s limit.${after ? ` Google says to wait ${after} seconds.` : ""} Wait, or choose the other model. The daily limit resets at midnight Pacific time.`, `आपकी key Google की सीमा तक पहुँच गई है।${after ? ` Google के अनुसार ${after} सेकंड रुकें।` : ""} रुकें, या दूसरा मॉडल चुनें। रोज़ की सीमा अमेरिकी पैसिफ़िक समय की आधी रात को फिर शुरू होती है।`),
    busy: t("Google’s service is busy. Try again in a minute.", "Google की सेवा व्यस्त है। एक मिनट बाद फिर कोशिश करें।"),
    network: t("Google could not be reached. Check your connection and try again.", "Google से संपर्क नहीं हुआ। इंटरनेट देखकर फिर कोशिश करें।"),
    timeout: t("Google took too long to answer. Try again, or send fewer pages.", "Google ने जवाब देने में बहुत देर की। फिर कोशिश करें, या कम पन्ने भेजें।"),
    refused: t("Google declined to read these pages. You can still mark by hand.", "Google ने ये पन्ने पढ़ने से मना किया। आप हाथ से जाँच सकते हैं।"),
    cut_short: t("The answer was cut short. Send fewer pages or questions at a time.", "जवाब अधूरा रह गया। एक बार में कम पन्ने या प्रश्न भेजें।"),
    bad_answer: t("Gemini’s answer was not in a usable form, twice. Try again or mark by hand.", "Gemini का जवाब दो बार काम लायक नहीं निकला। फिर कोशिश करें या हाथ से जाँचें।"),
    too_large: t("These pages are too large to send together. Remove a page or two.", "ये पन्ने एक साथ भेजने के लिए बहुत बड़े हैं। एक-दो पन्ने हटाएँ।"),
    request: t("Google could not process this request.", "Google यह अनुरोध पूरा नहीं कर सका।"),
  }[c];
}

export function Check() {
  const t = useT();
  const locale = useLocale();
  const [step, setStep] = useState<Step>("start");
  const [sheet, setSheet] = useState<Local[]>([]);
  const [paper, setPaper] = useState<Local[]>([]);
  const [answers, setAnswers] = useState<Local[]>([]);
  const [how, setHow] = useState<"photo" | "type">("photo");
  const [list, setList] = useState("");
  const [key, setKey] = useState("");
  const [model, setModel] = useState(GEMINI_MODELS[0].id);
  const [mine, setMine] = useState(false);
  const [draft, setDraft] = useState<Omit<SchemeDraft, "scheme"> | null>(null);
  const [scheme, setScheme] = useState<Scheme | null>(null);
  const [reading, setReading] = useState<ReadResult | null>(null);
  const [ideas, setIdeas] = useState<Record<string, Suggestion> | null>(null);
  const [marks, setMarks] = useState<Record<string, Decision>>({});
  const [busy, setBusy] = useState<Busy>(null);
  /** Pages still being opened, turned or covered must not be sent. */
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [usage, setUsage] = useState<Usage>({ requests: 0, input: 0, output: 0 });
  const stop = useRef<AbortController | null>(null);
  const top = useRef<HTMLHeadingElement>(null);

  const photos = useRef<Local[]>([]);
  useEffect(() => { photos.current = [...sheet, ...paper, ...answers]; }, [sheet, paper, answers]);
  useEffect(() => () => { stop.current?.abort(); for (const p of photos.current) URL.revokeObjectURL(p.url); }, []);
  const work = sheet.length > 0 || scheme !== null;
  useEffect(() => { if (!work) return; const h = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", h); return () => removeEventListener("beforeunload", h); }, [work]);

  const go = (s: Step) => { setStep(s); setErr(null); scrollTo({ top: 0 }); requestAnimationFrame(() => top.current?.focus({ preventScroll: true })); };
  /** New pages or a new scheme make an earlier reading and its suggestions worthless. */
  const forget = () => { setReading(null); setIdeas(null); setMarks({}); };
  const changeSheet = (fn: (p: Local[]) => Local[]) => { setSheet(fn); forget(); };
  const changeScheme = (s: Scheme) => { setScheme(s); forget(); };

  /** Runs one piece of work with the key, then adds up what it used, also when it fails. */
  async function withKey(fn: (p: ReturnType<typeof gemini>, signal: AbortSignal) => Promise<void>) {
    const c = new AbortController(), p = gemini(key.trim(), model);
    stop.current = c; setErr(null);
    try { await fn(p, c.signal); }
    catch (e) { if (!c.signal.aborted) setErr(aiText(e, t)); }
    finally { setBusy(null); setUsage((u) => ({ requests: u.requests + p.usage.requests, input: u.input + p.usage.input, output: u.output + p.usage.output })); }
  }
  const readPaper = () => withKey(async (p, signal) => {
    setBusy("paper");
    const all = await forSending([...paper, ...answers], MAX_INLINE);
    const { scheme: s, ...rest } = await p.extractQuestionPaper(all.slice(0, paper.length), all.slice(paper.length), locale, signal);
    changeScheme(s); setDraft(rest); go("scheme");
  });
  const checkPaper = () => withKey(async (p, signal) => {
    setBusy("reading");
    const pages = await forSending(sheet, MAX_INLINE);
    // A retry after a failed second stage does not pay for the first one again.
    let r = reading;
    if (!r) { r = await p.transcribeRegions(scheme!, pages, signal); setReading(r); }
    setBusy("marking");
    setIdeas(await p.suggestCriteria(scheme!, r, pages, locale, signal));
    setMarks({}); go("mark");
  });
  function typed() {
    const words = list.split(/[\s,;+]+/).filter(Boolean);
    const scale = words.every((w) => !/\./.test(w)) ? 1 : words.every((w) => Number.isInteger(Number(w) * 2)) ? 2 : 4;
    const parts = words.map((w) => toUnits(w, scale));
    if (!parts.length || parts.includes(null)) return setErr(t("Write the marks as numbers, such as 1, 2, 3, 4.", "अंक संख्याओं में लिखें, जैसे 1, 2, 3, 4।"));
    const questions = parts.map((m, i) => question(i + 1, m!, t("Correct answer", "सही उत्तर")));
    changeScheme({ scale, total: questions.reduce((n, q) => n + q.max, 0), rounding: "none", groups: [], questions });
    setDraft(null); go("scheme");
  }
  async function sample() { const p = await samplePage(); changeSheet((old) => { old.forEach((x) => URL.revokeObjectURL(x.url)); return [p]; }); setScheme(SAMPLE_SCHEME); setDraft(null); }
  function nextPaper() { for (const p of sheet) URL.revokeObjectURL(p.url); setSheet([]); forget(); go("start"); }

  const ready = key.trim().length > 10 && mine;
  const cancel = <button type="button" className="btn btn-quiet" onClick={() => { stop.current?.abort(); setBusy(null); }}>{t("Stop", "रोकें")}</button>;
  const progress = busy && <div className="flex flex-wrap items-center gap-3 rounded-ctl bg-sage px-4 py-3" role="status"><Spinner /><span className="min-w-0 flex-1">{{ paper: t("Gemini is reading the question paper. This can take a minute.", "Gemini प्रश्न पत्र पढ़ रहा है। एक मिनट लग सकता है।"), reading: t("Step 1 of 2: reading the handwriting", "चरण 1/2: लिखावट पढ़ी जा रही है"), marking: t("Step 2 of 2: comparing each answer with your scheme", "चरण 2/2: हर उत्तर आपकी योजना से मिलाया जा रहा है") }[busy]}</span>{cancel}</div>;
  const keyBox = (
    <section aria-labelledby="k" className="grid gap-4">
      <h2 id="k" className="text-2xl">{t("Your Gemini key", "आपकी Gemini key")}</h2>
      <p className="text-soft">{t("Open Google AI Studio, sign in with your Google account, press “Create API key” and copy it here. A Gemini app subscription is not a key. Google requires you to be 18 or older.", "Google AI Studio खोलें, अपने Google खाते से साइन इन करें, ‘Create API key’ दबाएँ और यहाँ पेस्ट करें। Gemini ऐप की सदस्यता key नहीं होती। Google के नियम से आपकी उम्र कम से कम 18 होनी चाहिए।")} <a className="link" href={KEY_PAGE} target="_blank" rel="noreferrer">{t("Open Google AI Studio", "Google AI Studio खोलें")}</a></p>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <Field label={t("API key", "API key")} hint={t("Used in this tab only. It goes to Google, never to CheckerSathi, and is forgotten when you close or reload the page.", "केवल इसी टैब में काम आती है। यह Google को जाती है, CheckerSathi को कभी नहीं, और पन्ना बंद या रीलोड करते ही मिट जाती है।")}>{(p) => <input {...p} className="field" type="password" autoComplete="off" autoCapitalize="none" spellCheck={false} name="gemini-key" data-1p-ignore data-lpignore="true" value={key} onChange={(e) => setKey(e.target.value)} />}</Field>
        <Field label={t("Model", "मॉडल")}>{(p) => <select {...p} className="field" value={model} onChange={(e) => setModel(e.target.value)}>{GEMINI_MODELS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>}</Field>
      </div>
      <Notice tone="warn">{t("Photos go from this browser straight to Google. With a free key, Google may use them to improve its products and people may read them.", "फ़ोटो इस ब्राउज़र से सीधे Google को जाती हैं। मुफ़्त key पर Google इन्हें अपने उत्पाद सुधारने में लगा सकता है और लोग इन्हें पढ़ सकते हैं।")} <a className="link" href={TERMS} target="_blank" rel="noreferrer">{t("Google’s terms", "Google की शर्तें")}</a></Notice>
      <label className="flex items-start gap-3"><input type="checkbox" className="mt-1 size-5 shrink-0 accent-action" checked={mine} onChange={(e) => setMine(e.target.checked)} /><span>{t("These are made-up papers or ones I wrote myself. No one else’s work or name is in them.", "ये बनाई हुई या मेरी अपनी लिखी कॉपियाँ हैं। इनमें किसी और का काम या नाम नहीं है।")}</span></label>
      <p className="text-soft">{t("One paper uses 2 requests, and reading a question paper uses 1 more.", "एक कॉपी में 2 अनुरोध लगते हैं, और प्रश्न पत्र पढ़ने में 1 और।")} <a className="link" href={LIMITS} target="_blank" rel="noreferrer">{t("See your key’s limits", "अपनी key की सीमा देखें")}</a>{usage.requests > 0 && <span> {t(`Used so far here: ${usage.requests} requests, ${usage.input + usage.output} tokens.`, `यहाँ अब तक: ${usage.requests} अनुरोध, ${usage.input + usage.output} टोकन।`)}</span>}</p>
    </section>
  );
  const h1 = "text-[clamp(1.8rem,1.3rem+2vw,2.75rem)] outline-none";

  if (step === "scheme" && scheme) {
    const found = checkScheme(scheme), open = draft?.noMarks.filter((id) => scheme.questions.some((q) => q.id === id)) ?? [];
    return (
      <div className="wrap grid gap-6 py-8 lg:py-12">
        <div><button type="button" className="min-h-11 font-semibold text-action hover:underline" onClick={() => go("start")}><span aria-hidden>← </span>{t("Photos", "फ़ोटो")}</button>
          <h1 ref={top} tabIndex={-1} className={h1}>{t("Is this your marking scheme?", "क्या यही आपकी अंक योजना है?")}</h1>
          <p className="mt-2 max-w-2xl text-soft">{t("The paper is checked against exactly what is written here. Correct anything that is wrong.", "कॉपी ठीक इसी के अनुसार जाँची जाएगी। जो ग़लत हो उसे सुधारें।")}</p></div>
        {draft && draft.issues.length > 0 && <Notice tone="warn"><ul className="grid list-disc gap-1 pl-5">{draft.issues.map((i, k) => <li key={k}>{i}</li>)}</ul></Notice>}
        <div className="grid gap-8 lg:grid-cols-[1fr_20rem] lg:gap-12">
          <div className="grid min-w-0 content-start gap-5">
            <SchemeEditor s={scheme} put={changeScheme} note={(q) => <>
              {open.includes(q.id) && <Notice tone="warn" action={<button type="button" className="btn btn-line" onClick={() => setDraft({ ...draft!, noMarks: draft!.noMarks.filter((x) => x !== q.id) })}>{t("The marks are right now", "अब अंक सही हैं")}</button>}>{t("The marks for this question could not be read. Set them.", "इस प्रश्न के अंक पढ़े नहीं जा सके। इन्हें भरें।")}</Notice>}
              {draft?.proposed.includes(q.id) && (q.answer || q.key) && <Notice tone="warn">{t("Gemini worked out this answer. It is not from your key, so check it.", "यह उत्तर Gemini ने ख़ुद निकाला है, आपकी कुंजी से नहीं है। इसे जाँच लें।")}</Notice>}
            </>} />
          </div>
          <aside className="lg:sticky lg:top-24 lg:self-start"><div className="panel grid gap-4 p-5">
            <div className="flex items-center justify-between gap-3 font-semibold"><span>{t("Maximum marks", "पूर्णांक")}</span><UnitInput units={scheme.total} scale={scheme.scale} label={t("Maximum marks", "पूर्णांक")} onChange={(total) => changeScheme({ ...scheme, total })} /></div>
            <p className="flex justify-between"><span>{t("Adds up to", "कुल जोड़")}</span><span className="tabular-nums font-semibold">{fmt(schemeMax(scheme), scheme.scale)}</span></p>
            {found.length > 0 && <ul className="grid list-disc gap-1.5 pl-5">{found.map((i, k) => <li key={k}>{issueText(i, t)}</li>)}</ul>}
            {err && <Notice tone="error">{err}</Notice>}
            {progress || <button type="button" className="btn btn-primary" disabled={!!found.length || !!open.length || !sheet.length || !ready} onClick={checkPaper}>{reading ? t("Try the marking step again", "अंक सुझाने का चरण फिर करें") : t("The scheme is right. Check the paper", "योजना सही है। कॉपी जाँचें")}</button>}
            {!sheet.length && <p className="text-soft">{t("Add photos of the answer sheet first.", "पहले उत्तर पुस्तिका की फ़ोटो जोड़ें।")}</p>}
            {err && !busy && <button type="button" className="btn btn-line" disabled={!!found.length || !sheet.length} onClick={() => { setReading(reading ?? { fragments: [], pageNotes: [], untraced: 0 }); setIdeas({}); go("mark"); }}>{t("Mark by hand instead", "इसके बदले हाथ से जाँचें")}</button>}
          </div></aside>
        </div>
        {(!ready || err) && keyBox}
      </div>
    );
  }

  if (step === "mark" && scheme && reading && ideas)
    return <Desk scheme={scheme} pages={sheet} reading={reading} ideas={ideas} marks={marks} setMarks={setMarks} model={GEMINI_MODELS.find((m) => m.id === model)!.name} top={top} onBack={() => go("scheme")} onNext={nextPaper} />;

  const canRead = how === "photo" ? paper.length > 0 : list.trim() !== "";
  return (
    <div className="wrap grid max-w-4xl gap-12 py-8 lg:py-12">
      <div><h1 ref={top} tabIndex={-1} className={h1}>{t("Check a paper with AI", "AI से कॉपी जाँचें")}</h1>
        <p className="mt-3 max-w-2xl text-lg text-soft">{t("Photograph the answer sheet and the question paper. Gemini reads the handwriting and suggests marks for each step. You correct them and confirm. No account needed, and nothing is saved.", "उत्तर पुस्तिका और प्रश्न पत्र की फ़ोटो लें। Gemini लिखावट पढ़कर हर चरण के अंक सुझाता है। आप सुधारकर पक्का करते हैं। खाता नहीं चाहिए, और कुछ भी सहेजा नहीं जाता।")}</p></div>

      <section aria-labelledby="a" className="grid gap-4">
        <h2 id="a" className="text-2xl">{t("The answer sheet", "उत्तर पुस्तिका")}</h2>
        <p className="text-soft">{t(`Up to ${LIMIT.sheet} pages of one paper, in order. Use the eye button to cover a name.`, `एक कॉपी के ${LIMIT.sheet} पन्नों तक, क्रम से। नाम ढकने के लिए आँख वाला बटन दबाएँ।`)}</p>
        <Shots id="sheet" name={t("Answer sheet", "उत्तर पुस्तिका")} pages={sheet} onPages={changeSheet} max={LIMIT.sheet} primary onBusy={setEditing} />
        <p><button type="button" className="link min-h-11" onClick={sample}>{t("No paper with you? Use a made-up one", "कॉपी पास नहीं है? बनाई हुई कॉपी लें")}</button></p>
      </section>

      {scheme ? (
        <section aria-labelledby="s" className="grid gap-4">
          <h2 id="s" className="text-2xl">{t("The marking scheme", "अंक योजना")}</h2>
          <div className="flex flex-wrap items-center gap-3"><p className="flex items-center gap-2 font-semibold"><Tick size={20} aria-hidden />{t(`${scheme.questions.length} questions, ${fmt(scheme.total, scheme.scale)} marks`, `${scheme.questions.length} प्रश्न, ${fmt(scheme.total, scheme.scale)} अंक`)}</p>
            <button type="button" className="btn btn-quiet" onClick={() => { setScheme(null); setDraft(null); forget(); }}>{t("Use a different one", "दूसरी योजना लें")}</button></div>
        </section>
      ) : (
        <section aria-labelledby="s" className="grid gap-4">
          <h2 id="s" className="text-2xl">{t("The question paper", "प्रश्न पत्र")}</h2>
          <div role="group" aria-label={t("How to give the marks", "अंक कैसे देंगे")} className="flex w-fit rounded-ctl border border-control bg-surface">
            {([["photo", t("Photograph it", "फ़ोटो लें")], ["type", t("Type the marks", "अंक लिखें")]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={how === k} onClick={() => setHow(k)} className={`min-h-12 px-4 font-semibold first:rounded-l-[13px] last:rounded-r-[13px] ${how === k ? "bg-lime" : "hover:bg-sage"}`}>{l}</button>)}
          </div>
          {how === "photo" ? <>
            <Shots id="paper" name={t("Question paper", "प्रश्न पत्र")} pages={paper} onPages={setPaper} max={LIMIT.paper} onBusy={setEditing} />
            <h3 className="mt-2 text-xl">{t("Answer key (optional)", "उत्तर कुंजी (वैकल्पिक)")}</h3>
            <p className="text-soft">{t("Without your key, Gemini works out the answers itself and you check them.", "कुंजी न हो तो Gemini उत्तर ख़ुद निकालता है और आप उन्हें जाँचते हैं।")}</p>
            <Shots id="key" name={t("Answer key", "उत्तर कुंजी")} pages={answers} onPages={setAnswers} max={LIMIT.key} onBusy={setEditing} />
          </> : <Field label={t("Marks for each question, in order", "हर प्रश्न के अंक, क्रम से")} hint={t("Example: 1, 2, 3, 4. You add the questions and answers next.", "उदाहरण: 1, 2, 3, 4। प्रश्न और उत्तर अगले पन्ने पर जोड़ें।")}>{(p) => <input {...p} className="field max-w-md" value={list} onChange={(e) => setList(e.target.value)} />}</Field>}
        </section>
      )}

      {keyBox}
      <div className="grid justify-items-start gap-3 border-t border-line pt-6">
        {err && <Notice tone="error">{err}</Notice>}
        {progress || (scheme
          ? <button type="button" className="btn btn-primary" disabled={editing} onClick={() => go("scheme")}>{t("Continue to the scheme", "योजना पर जाएँ")}</button>
          : how === "photo" ? <button type="button" className="btn btn-primary" disabled={!canRead || !ready || editing} onClick={readPaper}><KeyRound size={20} aria-hidden />{t("Read the question paper", "प्रश्न पत्र पढ़ें")}</button>
            : <button type="button" className="btn btn-primary" disabled={!canRead || editing} onClick={typed}>{t("Continue to the scheme", "योजना पर जाएँ")}</button>)}
        {!busy && !scheme && how === "photo" && (!canRead || !ready) && <p className="text-soft">{!canRead ? t("Add a photo of the question paper first.", "पहले प्रश्न पत्र की फ़ोटो जोड़ें।") : t("Add your key and tick the box first.", "पहले अपनी key डालें और बॉक्स पर टिक करें।")}</p>}
        <p className="text-soft">{t("Want to see the marking screen first?", "पहले जाँचने की स्क्रीन देखनी है?")} <Link className="link" href="/demo">{t("Try the sample without a key", "बिना key के नमूना आज़माएँ")}</Link></p>
      </div>
    </div>
  );
}

function Desk({ scheme, pages, reading, ideas, marks, setMarks, model, top, onBack, onNext }: {
  scheme: Scheme; pages: Local[]; reading: ReadResult; ideas: Record<string, Suggestion>; marks: Record<string, Decision>;
  setMarks: React.Dispatch<React.SetStateAction<Record<string, Decision>>>; model: string; top: React.RefObject<HTMLHeadingElement | null>; onBack: () => void; onNext: () => void;
}) {
  const t = useT();
  const qs = scheme.questions;
  const [at, setAt] = useState(qs[0].id);
  const [seen, setSeen] = useState<Record<string, "used" | "rejected">>({});
  const q = qs.find((x) => x.id === at)!, idea = ideas[at];
  const d = marks[at] ?? emptyDecision();
  const all = Object.fromEntries(qs.map((x) => [x.id, marks[x.id] ?? emptyDecision()]));
  const r = score(scheme, all);
  const edits = changedRows(scheme, ideas, all);
  const put = (v: Decision) => setMarks((m) => ({ ...m, [at]: v }));
  const decided = d.blank || q.criteria.every((c) => d.marks[c.id] !== undefined && d.marks[c.id] !== null);
  const loose = reading.fragments.filter((f) => !f.questionId);
  const first = reading.fragments.find((f) => f.questionId === at)?.pageId;
  const show = (id: string) => { setAt(id); top.current?.focus({ preventScroll: true }); };

  function csv() {
    const rows: (string | number)[][] = [["Question", "Marks", "Out of", "Status"], ...qs.map((x) => {
      const y = r.questions.find((z) => z.id === x.id)!;
      return [x.label, y.units! / scheme.scale, x.max / scheme.scale, y.state === "excluded" ? "not counted" : y.state === "blank" ? "not attempted" : "confirmed"];
    }), ["Total", r.total! / scheme.scale, r.max / scheme.scale, "confirmed"]];
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv" }));
    a.href = url; a.download = "checkersathi-paper.csv"; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="wrap grid gap-4 py-6 lg:py-8">
      <button type="button" className="no-print min-h-11 justify-self-start font-semibold text-action hover:underline" onClick={onBack}><span aria-hidden>← </span>{t("Marking scheme", "अंक योजना")}</button>
      {(reading.pageNotes.length > 0 || loose.length > 0 || reading.untraced > 0) && <div className="no-print"><Notice tone="warn">
        {reading.pageNotes.map((n, i) => <p key={i}>{n}</p>)}
        {reading.untraced > 0 && <p>{t("Part of the reading could not be traced to a page and was left out.", "पढ़ा गया कुछ हिस्सा किसी पन्ने से नहीं जुड़ा, इसलिए छोड़ दिया गया।")}</p>}
        {loose.length > 0 && <details><summary className="min-h-11 py-2 font-semibold">{t(`${loose.length} lines were not matched to a question`, `${loose.length} पंक्तियाँ किसी प्रश्न से नहीं जुड़ीं`)}</summary><ul className="grid gap-1 pb-2">{loose.map((f) => <li key={f.id} className="[overflow-wrap:anywhere]">{t(`Page ${f.pageId.slice(1)}:`, `पन्ना ${f.pageId.slice(1)}:`)} {f.text}</li>)}</ul></details>}
      </Notice></div>}
      <nav aria-label={t("Questions", "प्रश्न")} className="no-print flex gap-2 overflow-x-auto p-1">
        {qs.map((x) => <button key={x.id} type="button" aria-current={x.id === at ? "true" : undefined} onClick={() => show(x.id)} className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-4 font-semibold ${x.id === at ? "border-forest bg-forest text-white" : "border-control bg-surface"}`}>{x.label}{all[x.id].confirmed ? <Tick size={16} aria-label={t("confirmed", "पक्का")} /> : <span role="img" aria-label={t("pending", "लंबित")} className="size-2.5 rounded-full bg-amber" />}</button>)}
      </nav>
      <div className="no-print grid gap-4 md:landscape:grid-cols-2 lg:grid-cols-[55fr_45fr] lg:gap-8">
        <div className="grid h-[42dvh] md:landscape:sticky md:landscape:top-20 md:landscape:h-[calc(100dvh-6rem)] md:landscape:self-start"><Viewer pages={pages.map((p, i) => ({ id: `p${i + 1}`, width: p.width, height: p.height, rotation: 0, src: p.url }))} boxes={[]} focusKey={at} focusPage={first} label={t("Answer sheet", "उत्तर पुस्तिका")} /></div>
        <section aria-labelledby="cq" className="grid min-w-0 content-start gap-4">
          <div><h1 id="cq" ref={top} tabIndex={-1} className="text-2xl outline-none [overflow-wrap:anywhere]">{q.label}{q.text && `. ${q.text}`}</h1>
            {q.answer && <p className="mt-1 whitespace-pre-line text-soft">{t("Model answer:", "आदर्श उत्तर:")} {q.answer}</p>}</div>
          {idea && seen[at] !== "rejected" && <SuggestionPanel q={q} s={idea} scale={scheme.scale} reading={reading} used={seen[at] === "used"} onUse={() => { put(copyDraft(q, idea)); setSeen({ ...seen, [at]: "used" }); }} onReject={() => setSeen({ ...seen, [at]: "rejected" })} />}
          <div><h2 className="font-sans text-lg font-semibold">{t("Your marks", "आपके अंक")}</h2><Marks key={at} q={q} scale={scheme.scale} group={scheme.groups.find((g) => g.id === q.group)} d={d} onChange={put} /></div>
          {d.confirmed
            ? <p className="flex items-center gap-2 font-semibold"><Tick size={20} aria-hidden />{t("Confirmed.", "पक्का हुआ।")} <QuestionState q={q} d={d} /></p>
            : <button type="button" className="btn btn-primary" disabled={!decided || !!d.flag} onClick={() => { put({ ...d, confirmed: true }); const i = qs.indexOf(q), n = [...qs.slice(i + 1), ...qs.slice(0, i)].find((x) => !all[x.id].confirmed); if (n) show(n.id); }}>{t("Confirm question", "प्रश्न पक्का करें")}</button>}
        </section>
      </div>

      <section aria-labelledby="res" className="mt-6 grid max-w-2xl gap-4 border-t-2 border-ink pt-6">
        <h2 id="res" className="text-2xl">{t("Result", "परिणाम")}</h2>
        <ul className="divide-y divide-line">{qs.map((x) => { const u = all[x.id].confirmed ? questionUnits(x, all[x.id]) : null, y = r.questions.find((z) => z.id === x.id)!; return (
          <li key={x.id} className="flex items-center justify-between gap-3 py-2"><span className="font-semibold">{x.label}</span><span className="text-soft">{y.state === "excluded" ? t("Not counted, choice rule", "नहीं गिना, विकल्प नियम") : <QuestionState q={x} d={all[x.id]} />}</span><span className="tabular-nums font-semibold">{u === null ? "–" : fmt(u, scheme.scale)}/{fmt(x.max, scheme.scale)}</span></li>); })}</ul>
        <p className={`flex items-baseline justify-between rounded-ctl px-4 py-3 font-display text-2xl font-semibold ${r.total === null ? "bg-amber/40" : "bg-lime"}`} aria-live="polite"><span>{r.total === null ? t("So far", "अब तक") : t("Total", "कुल")}</span><span className="tabular-nums">{fmt(r.total ?? r.soFar, scheme.scale)} / {fmt(r.max, scheme.scale)}</span></p>
        {r.total === null
          ? <p className="text-soft">{t(`${[...new Set(r.unresolved.map((u) => u.label))].join(", ")} still needs you.`, `${[...new Set(r.unresolved.map((u) => u.label))].join(", ")} पर निर्णय बाकी है।`)}</p>
          : <>
            {edits.suggested > 0 && <p className="text-soft">{t(`${model} suggested marks for ${edits.suggested} rows. You changed ${edits.changed}.`, `${model} ने ${edits.suggested} पंक्तियों पर अंक सुझाए। आपने ${edits.changed} बदले।`)}</p>}
            <div className="no-print flex flex-wrap gap-3">
              <button type="button" className="btn btn-primary" onClick={onNext}>{t("Check the next paper", "अगली कॉपी जाँचें")}</button>
              <button type="button" className="btn btn-line" onClick={csv}><Download size={20} aria-hidden />CSV</button>
              <button type="button" className="btn btn-line" onClick={() => print()}><Printer size={20} aria-hidden />{t("Print", "प्रिंट")}</button>
            </div>
            <p className="no-print text-soft">{t("Nothing is saved here. Download or print before you move on. The next paper uses the same scheme and key.", "यहाँ कुछ सहेजा नहीं जाता। आगे बढ़ने से पहले डाउनलोड या प्रिंट कर लें। अगली कॉपी में यही योजना और key रहेगी।")}</p>
          </>}
      </section>
    </div>
  );
}
