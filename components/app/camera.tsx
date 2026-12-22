"use client";
import { Images, X, Zap, ZapOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Notice, Spinner } from "@/components/ui";
import { toPage, type Local } from "@/lib/images";
import { useT } from "@/lib/i18n";

/** Live preview stays on this device. The camera stops on close, on unmount and when the tab is hidden. */
export function Camera({ who, count, full, onShot, onClose, onGallery }: { who: string; count: number; full: boolean; onShot: (p: Local) => void; onClose: () => void; onGallery: () => void }) {
  const t = useT();
  const box = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [state, setState] = useState<"starting" | "live" | "paused" | "denied" | "none">("starting");
  const [torch, setTorch] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [go, setGo] = useState(0);

  useEffect(() => { const d = box.current!; if (!d.open) d.showModal(); }, []);
  useEffect(() => {
    let dead = false;
    const stop = () => { stream.current?.getTracks().forEach((x) => x.stop()); stream.current = null; };
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setState("none");
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
        if (dead) return s.getTracks().forEach((x) => x.stop());
        stream.current = s; video.current!.srcObject = s; await video.current!.play().catch(() => {});
        const cap = s.getVideoTracks()[0].getCapabilities?.() as { torch?: boolean } | undefined;
        setTorch(cap?.torch ? false : null); setState("live");
      } catch (e) { if (!dead) setState((e as Error).name === "NotAllowedError" ? "denied" : "none"); }
    })();
    const hide = () => { if (document.hidden && stream.current) { stop(); setState("paused"); } };
    document.addEventListener("visibilitychange", hide);
    return () => { dead = true; stop(); document.removeEventListener("visibilitychange", hide); };
  }, [go]);

  async function shoot() {
    const v = video.current!;
    if (busy || !v.videoWidth) return;
    setBusy(true);
    try { onShot(await toPage(v, v.videoWidth, v.videoHeight)); navigator.vibrate?.(30); } finally { setBusy(false); }
  }
  const off = state !== "live";
  return (
    <dialog ref={box} aria-label={t("Camera", "कैमरा")} onCancel={(e) => { e.preventDefault(); onClose(); }} className="on-dark m-0 h-dvh max-h-none w-screen max-w-none bg-ink p-0 text-white">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-[max(8px,env(safe-area-inset-top))]">
          <button type="button" className="grid size-12 place-items-center rounded-full hover:bg-white/10" aria-label={t("Close camera", "कैमरा बंद करें")} onClick={onClose}><X aria-hidden /></button>
          <p className="min-w-0 truncate rounded-full bg-lime px-4 py-1.5 font-semibold text-ink">{who}</p>
          {torch === null ? <span className="size-12" /> : <button type="button" aria-pressed={torch} aria-label={t("Torch", "टॉर्च")} className="grid size-12 place-items-center rounded-full hover:bg-white/10" onClick={async () => { try { await stream.current!.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { setTorch(null); } }}>{torch ? <Zap aria-hidden /> : <ZapOff aria-hidden />}</button>}
        </div>
        <div className="relative min-h-0 flex-1 bg-black">
          <video ref={video} playsInline muted className={`size-full object-contain ${off ? "invisible" : ""}`} />
          {!off && <div aria-hidden className="pointer-events-none absolute inset-[5%]">{["left-0 top-0 border-l-[5px] border-t-[5px]", "right-0 top-0 border-r-[5px] border-t-[5px]", "bottom-0 left-0 border-b-[5px] border-l-[5px]", "bottom-0 right-0 border-b-[5px] border-r-[5px]"].map((c) => <span key={c} className={`absolute size-10 border-lime ${c}`} />)}</div>}
          {!off && <p className="absolute inset-x-4 bottom-4 mx-auto w-fit rounded-full bg-ink/85 px-4 py-2 text-center">{full ? t("This paper is full. Close to review the pages.", "इस कॉपी में और पन्ने नहीं जुड़ेंगे।") : t("Fit the whole page inside the corners", "पूरा पन्ना कोनों के अंदर रखें")}</p>}
          {off && <div className="absolute inset-0 grid place-content-center justify-items-center gap-4 p-6 text-center">
            {state === "starting" ? <Spinner /> : <><p className="max-w-sm text-lg">{state === "denied" ? t("Camera access is off for this site. Allow it in the browser settings, or choose photos instead.", "इस साइट के लिए कैमरा बंद है। ब्राउज़र सेटिंग में अनुमति दें, या फ़ोटो चुनें।") : state === "paused" ? t("Camera paused while you were away.", "आपके जाने पर कैमरा रुक गया।") : t("No camera was found here. Choose photos or a PDF instead.", "यहाँ कैमरा नहीं मिला। फ़ोटो या PDF चुनें।")}</p>
              <button type="button" className="btn btn-lime" onClick={() => { if (state === "paused") { setState("starting"); setGo(go + 1); } else onGallery(); }}>{state === "paused" ? t("Resume", "फिर चालू करें") : t("Choose photos", "फ़ोटो चुनें")}</button></>}</div>}
        </div>
        <div className="grid grid-cols-3 items-center px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-4">
          <button type="button" className="justify-self-start rounded-ctl px-3 py-2 font-semibold hover:bg-white/10" onClick={onGallery}><Images className="mx-auto" aria-hidden />{t("Gallery", "गैलरी")}</button>
          <button type="button" aria-label={t("Take photo", "फ़ोटो लें")} disabled={off || busy || full} onClick={shoot} className="size-[76px] justify-self-center rounded-full border-4 border-white bg-white ring-4 ring-inset ring-ink transition-transform active:scale-95 disabled:opacity-40" />
          <button type="button" className="min-h-12 justify-self-end rounded-ctl border border-white/60 px-4 font-semibold hover:bg-white/10" onClick={onClose} aria-live="polite">{count ? t(`Done (${count})`, `हो गया (${count})`) : t("Done", "हो गया")}</button>
        </div>
      </div>
    </dialog>
  );
}
export function CameraNote() { const t = useT(); return <Notice>{t("Your browser will ask for the camera. The live picture stays on this phone. Only photos you upload are sent, and only to CheckerSathi.", "ब्राउज़र कैमरे की अनुमति माँगेगा। लाइव तस्वीर इसी फ़ोन पर रहती है। केवल आपकी अपलोड की हुई फ़ोटो जाती हैं, और केवल CheckerSathi को।")}</Notice>; }
