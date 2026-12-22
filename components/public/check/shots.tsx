"use client";
import { Camera as Cam, EyeOff, FileText, Images, RotateCw, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Camera } from "@/components/app/camera";
import { Viewer } from "@/components/app/viewer";
import { Dialog, Notice, Spinner } from "@/components/ui";
import { cover, fromImage, fromPdf, turn, type Local } from "@/lib/images";
import { useT } from "@/lib/i18n";
import type { Evidence } from "@/lib/service";

/** Photos that stay in this tab. Nothing here sends anything. */
export function Shots({ name, id, pages, onPages, max, primary, onBusy }: { name: string; id: string; pages: Local[]; onPages: (fn: (p: Local[]) => Local[]) => void; max: number; primary?: boolean; onBusy?: (b: boolean) => void }) {
  const t = useT();
  const [camera, setCamera] = useState(false);
  const [busy, mark] = useState(false);
  const setBusy = (b: boolean) => { mark(b); onBusy?.(b); };
  const [err, setErr] = useState<string | null>(null);
  const [hide, setHide] = useState<Local | null>(null);
  const [boxes, setBoxes] = useState<Evidence>([]);
  const photos = useRef<HTMLInputElement>(null);
  const pdf = useRef<HTMLInputElement>(null);
  const full = pages.length >= max;
  const add = (l: Local) => onPages((p) => (p.length >= max || p.some((x) => x.sha === l.sha) ? p : [...p, l]));
  /** One change at a time. A cover drawn on a page that is still being rotated would otherwise be lost without a word. */
  async function edit(old: Local, change: Promise<Local>) {
    setBusy(true); setErr(null);
    try { const l = await change; onPages((p) => p.map((x) => (x.id === old.id ? l : x))); URL.revokeObjectURL(old.url); }
    catch { setErr(t("That change could not be made. The page is as it was before.", "यह बदलाव नहीं हो सका। पन्ना पहले जैसा ही है।")); }
    setBusy(false);
  }
  const warn: Record<string, string> = { blurry: t("May be blurry", "धुँधला हो सकता है"), dark: t("Looks dark", "अँधेरा लग रहा है"), small: t("Low resolution", "कम रेज़ोल्यूशन") };

  async function files(input: HTMLInputElement) {
    const list = [...(input.files ?? [])];
    input.value = "";
    if (!list.length) return;
    setCamera(false); setBusy(true); setErr(null);
    let room = max - pages.length;
    for (const f of list) {
      if (room < 1) { setErr(t(`Up to ${max} pages here.`, `यहाँ ${max} पन्नों तक।`)); break; }
      try {
        if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) await fromPdf(f, room, (l) => { room--; add(l); });
        else { add(await fromImage(f)); room--; }
      } catch (e) {
        setErr((e as Error).message === "pages" ? t(`That PDF has more pages than fit here. There is room for ${room}.`, `इस PDF में जगह से ज़्यादा पन्ने हैं। ${room} की जगह है।`)
          : t(`“${f.name}” could not be opened. Try a JPG, PNG or unlocked PDF.`, `“${f.name}” नहीं खुली। JPG, PNG या बिना पासवर्ड वाली PDF आज़माएँ।`));
      }
    }
    setBusy(false);
  }
  const icon = "grid size-11 place-items-center rounded-ctl hover:bg-sage disabled:opacity-40";
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`btn ${primary && !pages.length ? "btn-primary" : "btn-line"}`} disabled={full || busy} onClick={() => setCamera(true)}><Cam size={20} aria-hidden />{pages.length ? t("Add page", "पन्ना जोड़ें") : t("Take photo", "फ़ोटो लें")}</button>
        <button type="button" className="btn btn-line" disabled={full || busy} onClick={() => photos.current!.click()}><Images size={20} aria-hidden />{t("Choose photos", "फ़ोटो चुनें")}</button>
        <button type="button" className="btn btn-line" disabled={full || busy} onClick={() => pdf.current!.click()}><FileText size={20} aria-hidden />PDF</button>
        <input ref={photos} type="file" accept="image/*" multiple className="sr-only" tabIndex={-1} aria-hidden data-testid={`${id}-photos`} onChange={(e) => files(e.target)} />
        <input ref={pdf} type="file" accept="application/pdf" className="sr-only" tabIndex={-1} aria-hidden data-testid={`${id}-pdf`} onChange={(e) => files(e.target)} />
      </div>
      {busy && <p className="flex items-center gap-2" role="status"><Spinner />{t("Preparing pages", "पन्ने तैयार हो रहे हैं")}</p>}
      {err && <Notice tone="error">{err}</Notice>}
      {pages.length > 0 && <ol className="flex flex-wrap gap-3" aria-label={name}>
        {pages.map((p, i) => (
          <li key={p.id} className="panel w-36 overflow-hidden">
            <div className="relative h-40 bg-line/50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={t(`${name}, page ${i + 1}`, `${name}, पन्ना ${i + 1}`)} className="size-full object-contain" />
              <span className="absolute left-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-lime font-semibold" aria-hidden>{i + 1}</span>
            </div>
            {p.warnings.length > 0 && <p className="bg-amber/40 px-2 py-1 text-[.9rem]">{p.warnings.map((w) => warn[w]).filter(Boolean).join(". ")}</p>}
            <div className="flex justify-between">
              <button type="button" className={icon} title={t("Rotate", "घुमाएँ")} aria-label={t(`Rotate page ${i + 1}`, `पन्ना ${i + 1} घुमाएँ`)} disabled={busy} onClick={() => edit(p, turn(p))}><RotateCw size={18} aria-hidden /></button>
              <button type="button" className={icon} title={t("Cover a name", "नाम ढकें")} aria-label={t(`Cover a name on page ${i + 1}`, `पन्ना ${i + 1} पर नाम ढकें`)} disabled={busy} onClick={() => { setBoxes([]); setHide(p); }}><EyeOff size={18} aria-hidden /></button>
              <button type="button" className={icon} title={t("Remove", "हटाएँ")} aria-label={t(`Remove page ${i + 1}`, `पन्ना ${i + 1} हटाएँ`)} disabled={busy} onClick={() => { onPages((all) => all.filter((x) => x.id !== p.id)); URL.revokeObjectURL(p.url); }}><Trash2 size={18} aria-hidden /></button>
            </div>
          </li>
        ))}
      </ol>}
      {camera && <Camera who={name} count={pages.length} full={full} onShot={add} onClose={() => setCamera(false)} onGallery={() => photos.current!.click()} />}
      <Dialog open={!!hide} onClose={() => setHide(null)} title={t("Cover a name", "नाम ढकें")}>
        <p>{t("Tap “Draw a cover”, then drag over the name or roll number. The covered part is painted over before anything is sent.", "‘ढकने की जगह बनाएँ’ दबाएँ, फिर नाम या रोल नंबर पर खींचें। भेजने से पहले वह हिस्सा रंग दिया जाता है।")}</p>
        {hide && <div className="grid h-[50dvh]"><Viewer pages={[{ ...hide, rotation: 0, src: hide.url }]} boxes={boxes} onBoxes={setBoxes} focusKey="" label={t("Page", "पन्ना")} drawLabel={t("Draw a cover", "ढकने की जगह बनाएँ")} /></div>}
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" disabled={!boxes.length} onClick={() => { const p = hide!; setHide(null); void edit(p, cover(p, boxes)); }}>{t("Cover it", "ढक दें")}</button>
          <button type="button" className="btn btn-quiet" onClick={() => setHide(null)}>{t("Cancel", "रद्द करें")}</button>
        </div>
      </Dialog>
    </div>
  );
}
