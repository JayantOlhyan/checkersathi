"use client";
import { ArrowDown, ArrowUp, Camera as Cam, Check, FileText, Images, RotateCw, Trash2, UploadCloud } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Camera, CameraNote } from "./camera";
import { Dialog, Notice, Spinner } from "@/components/ui";
import { api, ApiError, explain } from "@/lib/client";
import { fromImage, fromPdf, type Local } from "@/lib/images";
import { useT } from "@/lib/i18n";
import type { AttemptView } from "@/lib/service";

type P = { id: string; url: string; sha: string; rotation: number; crop: AttemptView["pages"][number]["crop"]; warnings: string[]; blob?: Blob; state: "local" | "uploading" | "failed" | "stored"; };
const MAX_PAGES = 24;

export function PageEditor({ a, nextRoll }: { a: AttemptView; nextRoll: string | null }) {
  const t = useT();
  const router = useRouter();
  const [pages, setPages] = useState<P[]>(() => a.pages.map((p) => ({ id: p.id, url: `/api/pages/${p.id}`, sha: p.sha256, rotation: p.rotation, crop: p.crop, warnings: p.warnings, state: "stored" })));
  const [revision, setRevision] = useState(a.revision);
  const [camera, setCamera] = useState(false);
  const [retake, setRetake] = useState<string | null>(null);
  const [zoom, setZoom] = useState<P | null>(null);
  const [undo, setUndo] = useState<{ p: P; at: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<"reading" | "uploading" | null>(null);
  const [finished, setFinished] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const photos = useRef<HTMLInputElement>(null);
  const pdf = useRef<HTMLInputElement>(null);
  const list = useRef(pages);
  useEffect(() => { list.current = pages; }, [pages]);
  const who = [a.exam.class_name, t(`Roll ${a.roll}`, `रोल ${a.roll}`), t(`Set ${a.exam.set_label}`, `सेट ${a.exam.set_label}`)].join(" · ");
  const unsent = pages.some((p) => p.state !== "stored");
  const dirty = touched && finished === null;

  useEffect(() => { if (!dirty) return; const h = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener("beforeunload", h); return () => removeEventListener("beforeunload", h); }, [dirty]);
  useEffect(() => () => { for (const p of list.current) if (p.blob) URL.revokeObjectURL(p.url); }, []);

  const change = (fn: (p: P[]) => P[]) => { setPages((p) => { const n = fn(p); list.current = n; return n; }); setTouched(true); setFinished(null); };
  function add(l: Local) {
    const p: P = { id: l.id, url: l.url, sha: l.sha, rotation: 0, crop: null, blob: l.blob, state: "local", warnings: [...l.warnings, ...(list.current.some((x) => x.sha === l.sha) ? ["duplicate"] : [])] };
    if (retake) { change((all) => all.map((x) => (x.id === retake ? p : x))); setRetake(null); setCamera(false); } else change((all) => [...all, p]);
  }
  async function files(fs: FileList | null) {
    if (!fs?.length) return;
    setCamera(false); setBusy("reading"); setErr(null);
    for (const f of [...fs]) {
      const room = MAX_PAGES - list.current.length + (retake ? 1 : 0);
      if (room < 1) { setErr(t(`A paper can have up to ${MAX_PAGES} pages.`, `एक कॉपी में ${MAX_PAGES} तक पन्ने हो सकते हैं।`)); break; }
      try { if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) await fromPdf(f, room, add); else add(await fromImage(f)); }
      catch (e) { setErr((e as Error).message === "pages" ? t(`That PDF has too many pages. There is room for ${room}.`, `इस PDF में ज़्यादा पन्ने हैं। ${room} की जगह है।`) : t(`“${f.name}” could not be opened. It may be damaged, locked with a password, or a type this browser can’t read. Try a JPG, PNG or PDF.`, `“${f.name}” नहीं खुली। फ़ाइल ख़राब, पासवर्ड वाली या ऐसी हो सकती है जिसे यह ब्राउज़र नहीं पढ़ सकता। JPG, PNG या PDF आज़माएँ।`)); }
    }
    setRetake(null); setBusy(null);
  }
  const state = (id: string, s: P["state"]) => setPages((all) => { const n = all.map((p) => (p.id === id ? { ...p, state: s } : p)); list.current = n; return n; });

  async function upload() {
    setBusy("uploading"); setErr(null);
    const todo = list.current.filter((p) => p.state !== "stored");
    let last: unknown = null;
    const worker = async () => {
      for (let p = todo.shift(); p; p = todo.shift()) {
        state(p.id, "uploading");
        try { await api("PUT", `/api/attempts/${a.id}/pages/${p.id}`, p.blob, { headers: { "Content-Type": "image/jpeg", "X-Sha256": p.sha } }); state(p.id, "stored"); }
        catch (e) { last = e; state(p.id, "failed"); }
      }
    };
    await Promise.all([worker(), worker()]);
    if (last) { setErr(explain(last, t)); setBusy(null); return; }
    try {
      const r = await api<{ revision: number; pages: number }>("PATCH", `/api/attempts/${a.id}/pages`, { revision, pages: list.current.map(({ id, rotation, crop, warnings }) => ({ id, rotation, crop, warnings })) });
      setRevision(r.revision); setTouched(false); setUndo(null); setFinished(r.pages); scrollTo({ top: 0 });
    } catch (e) { setErr(explain(e, t)); if (e instanceof ApiError && e.code === "stale") setTouched(false); }
    setBusy(null);
  }
  const warn: Record<string, string> = { blurry: t("May be blurry. Zoom in and check you can read it.", "धुँधला हो सकता है। ज़ूम करके देखें कि पढ़ा जा रहा है।"), dark: t("Looks dark. More light may help.", "अँधेरा लग रहा है। ज़्यादा रोशनी में लें।"), small: t("Low resolution. Small writing may be hard to read.", "कम रेज़ोल्यूशन। छोटी लिखावट पढ़ना मुश्किल हो सकता है।"), duplicate: t("Same photo as another page.", "यह फ़ोटो दूसरे पन्ने जैसी ही है।") };
  const failed = pages.some((p) => p.state === "failed");

  if (a.status === "approved") return <Notice action={<Link className="btn btn-line" href={`/app/scripts/${a.id}`}>{t("Open paper", "कॉपी खोलें")}</Link>}>{t("This paper is approved. Reopen it to change its pages.", "यह कॉपी स्वीकृत है। पन्ने बदलने के लिए इसे फिर खोलें।")}</Notice>;
  return (
    <div className="grid gap-5">
      <p className="sticky top-0 z-20 -mx-4 bg-lime px-4 py-2 font-semibold sm:mx-0 sm:rounded-ctl">{who}{a.name && ` · ${a.name}`}</p>
      {a.status === "rescan" && finished === null && <Notice tone="warn">{t("Rescan asked for.", "दोबारा स्कैन करना है।")} {a.rescan_note}</Notice>}
      {err && <Notice tone="error">{err}</Notice>}
      {finished !== null && (
        <section className="panel grid gap-4 p-5" aria-live="polite">
          <h2 className="flex items-center gap-2 text-2xl"><Check aria-hidden />{finished === 1 ? t("1 page saved", "1 पन्ना सहेजा गया") : t(`${finished} pages saved`, `${finished} पन्ने सहेजे गए`)}</h2>
          <div className="flex flex-wrap gap-3">
            {nextRoll && <Link className="btn btn-primary" href={`/app/exams/${a.exam.id}/scan?roll=${encodeURIComponent(nextRoll)}`}>{t(`Next: scan roll ${nextRoll}`, `अगला: रोल ${nextRoll}`)}</Link>}
            <Link className={`btn ${nextRoll ? "btn-line" : "btn-primary"}`} href={`/app/scripts/${a.id}/review/${a.scheme.questions[0].id}`}>{t("Mark this paper now", "यह कॉपी अभी जाँचें")}</Link>
          </div>
        </section>
      )}
      {!pages.length && <CameraNote />}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={`btn ${pages.length ? "btn-line" : "btn-primary"}`} disabled={!!busy || pages.length >= MAX_PAGES} onClick={() => { setRetake(null); setCamera(true); }}><Cam size={20} aria-hidden />{pages.length ? t("Add page", "पन्ना जोड़ें") : t("Open camera", "कैमरा खोलें")}</button>
        <button type="button" className="btn btn-line" disabled={!!busy} onClick={() => { setRetake(null); photos.current!.click(); }}><Images size={20} aria-hidden />{t("Choose photos", "फ़ोटो चुनें")}</button>
        <button type="button" className="btn btn-line" disabled={!!busy} onClick={() => { setRetake(null); pdf.current!.click(); }}><FileText size={20} aria-hidden />{t("Choose PDF", "PDF चुनें")}</button>
        <input ref={photos} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden data-testid="photos" onChange={(e) => { files(e.target.files).then(() => { if (photos.current) photos.current.value = ""; }); }} />
        <input ref={pdf} type="file" accept="application/pdf" className="sr-only" tabIndex={-1} aria-hidden data-testid="pdf" onChange={(e) => { files(e.target.files).then(() => { if (pdf.current) pdf.current.value = ""; }); }} />
      </div>
      {!pages.length && <p className="text-soft">{t(`Up to ${MAX_PAGES} pages. JPG, PNG or PDF. HEIC works where the browser supports it.`, `${MAX_PAGES} पन्नों तक। JPG, PNG या PDF। HEIC वहीं चलेगा जहाँ ब्राउज़र उसे पढ़ सके।`)}</p>}
      {busy === "reading" && <p className="flex items-center gap-2" role="status"><Spinner />{t("Reading pages", "पन्ने पढ़ रहे हैं")}</p>}

      {pages.length > 0 && <>
        <h2 className="text-xl">{pages.length === 1 ? t(`1 page for roll ${a.roll}`, `रोल ${a.roll} का 1 पन्ना`) : t(`${pages.length} pages for roll ${a.roll}`, `रोल ${a.roll} के ${pages.length} पन्ने`)}</h2>
        <ol className="grid gap-3 md:grid-cols-2">
          {pages.map((p, i) => (
            <li key={p.id} className="panel flex gap-4 p-3">
              <button type="button" className="relative h-44 w-32 shrink-0 overflow-hidden rounded-lg bg-line/50" aria-label={t(`Zoom page ${i + 1}`, `पन्ना ${i + 1} बड़ा करें`)} onClick={() => setZoom(p)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt="" className="size-full object-contain transition-transform" style={{ transform: `rotate(${p.rotation}deg)${p.rotation % 180 ? " scale(.72)" : ""}` }} />
                <span className="absolute left-1.5 top-1.5 grid size-8 place-items-center rounded-full bg-lime font-semibold">{i + 1}</span></button>
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                <div className="grid gap-1 text-[.95rem]"><p className="flex items-center gap-1.5 font-semibold">{p.state === "uploading" && <Spinner />}{{ local: t("On this device only", "केवल इस डिवाइस पर"), uploading: t("Uploading", "अपलोड हो रहा है"), failed: t("Not uploaded", "अपलोड नहीं हुआ"), stored: t("Uploaded", "अपलोड हो गया") }[p.state]}</p>{p.warnings.map((w) => <p key={w} className="rounded-lg bg-amber/40 px-2 py-1">{warn[w]}</p>)}</div>
                <div className="flex flex-wrap">
                  {([[RotateCw, t(`Rotate page ${i + 1}`, `पन्ना ${i + 1} घुमाएँ`), () => change((all) => all.map((x) => (x.id === p.id ? { ...x, rotation: (x.rotation + 90) % 360 } : x))), false],
                    [Cam, t(`Retake page ${i + 1}`, `पन्ना ${i + 1} दोबारा लें`), () => { setRetake(p.id); setCamera(true); }, false],
                    [ArrowUp, t(`Move page ${i + 1} earlier`, `पन्ना ${i + 1} पहले करें`), () => change((all) => { const n = [...all]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n; }), i === 0],
                    [ArrowDown, t(`Move page ${i + 1} later`, `पन्ना ${i + 1} बाद में करें`), () => change((all) => { const n = [...all]; [n[i + 1], n[i]] = [n[i], n[i + 1]]; return n; }), i === pages.length - 1],
                    [Trash2, t(`Remove page ${i + 1}`, `पन्ना ${i + 1} हटाएँ`), () => { setUndo({ p, at: i }); change((all) => all.filter((x) => x.id !== p.id)); }, false]] as const).map(([Icon, label, fn, off]) => <button key={label} type="button" title={label} aria-label={label} disabled={off || !!busy} onClick={fn} className="grid size-11 place-items-center rounded-ctl hover:bg-sage disabled:opacity-35"><Icon size={20} aria-hidden /></button>)}
                </div></div></li>
          ))}
        </ol></>}
      {undo && <Notice action={<button type="button" className="btn btn-quiet" onClick={() => { change((all) => [...all.slice(0, undo.at), undo.p, ...all.slice(undo.at)]); setUndo(null); }}>{t("Undo", "वापस लाएँ")}</button>}>{t("Page removed.", "पन्ना हटाया गया।")}</Notice>}
      {pages.length > 0 && finished === null && (touched || a.status !== "review") && <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 lg:bottom-4">
        <button type="button" className="btn btn-primary w-full sm:w-auto" disabled={!!busy} onClick={upload}>{busy === "uploading" ? <Spinner /> : <UploadCloud size={20} aria-hidden />}{busy === "uploading" ? t("Uploading. Keep this page open.", "अपलोड हो रहा है। यह पन्ना खुला रखें।") : failed ? t("Try failed pages again", "बचे पन्ने फिर भेजें") : unsent ? (pages.length === 1 ? t("Upload 1 page", "1 पन्ना अपलोड करें") : t(`Upload ${pages.length} pages`, `${pages.length} पन्ने अपलोड करें`)) : t("Save page changes", "पन्नों के बदलाव सहेजें")}</button></div>}
      {camera && <Camera who={who} count={pages.length} full={pages.length >= MAX_PAGES && !retake} onShot={add} onClose={() => { setCamera(false); setRetake(null); }} onGallery={() => photos.current!.click()} />}
      <Dialog open={!!zoom} onClose={() => setZoom(null)} title={t("Page", "पन्ना")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {zoom && <div className="max-h-[70dvh] overflow-auto" tabIndex={0}><img src={zoom.url} alt={t("Scanned page", "स्कैन किया पन्ना")} className="w-[200%] max-w-none" /></div>}
        <button type="button" className="btn btn-line" onClick={() => setZoom(null)}>{t("Close", "बंद करें")}</button></Dialog>
      {dirty && a.pages.length > 0 && a.status === "review" && <p className="text-soft">{t("If you add, retake or remove a page, you will confirm each question again. Your marks are kept.", "पन्ना जोड़ने, दोबारा लेने या हटाने पर हर प्रश्न फिर पक्का करना होगा। अंक बने रहेंगे।")}</p>}
      <button type="button" className="btn btn-quiet justify-self-start" onClick={() => { if (!dirty || confirmLeave(t("Leave without uploading? Photos not uploaded will be lost.", "अपलोड किए बिना जाएँ? जो फ़ोटो अपलोड नहीं हुईं वे खो जाएँगी।"))) router.push(`/app/exams/${a.exam.id}/scan`); }}>{t("Back to roll list", "रोल सूची पर लौटें")}</button>
    </div>
  );
}
const confirmLeave = (m: string) => window.confirm(m);
