"use client";
import { ScanSearch, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n";
import type { Evidence, Page } from "@/lib/service";

type Box = Evidence[number];
/** Screen position to the stored, unrotated photo. Boxes stay right if the page is rotated later. */
const toPhoto = (u: number, v: number, r: number) => (r === 90 ? [v, 1 - u] : r === 180 ? [1 - u, 1 - v] : r === 270 ? [1 - v, u] : [u, v]);

type Shown = Pick<Page, "id" | "width" | "height" | "rotation"> & { src?: string };
export function Viewer({ pages, boxes, onBoxes, label, focusKey, focusPage, drawLabel }: {
  pages: Shown[]; boxes: Evidence; onBoxes?: (b: Evidence) => void; label: string; focusKey: string;
  /** Brings this page into view when there is no marked place. */
  focusPage?: string; drawLabel?: string;
}) {
  const t = useT();
  const [zoom, setZoom] = useState(1);
  const [draw, setDraw] = useState(false);
  const [live, setLive] = useState<Box | null>(null);
  const start = useRef<[number, number] | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const known = useRef(boxes);
  useEffect(() => { known.current = boxes; }, [boxes]);

  // Moving to another question brings its marked place into view.
  useEffect(() => {
    const b = known.current[0];
    const el = scroller.current?.querySelector<HTMLElement>(b ? `[data-box="${b.page}"]` : `[data-page="${focusPage}"]`);
    if (el && scroller.current) { const s = scroller.current, r = el.getBoundingClientRect(), o = s.getBoundingClientRect(); s.scrollBy({ top: r.top - o.top - 40, left: r.left - o.left - 40, behavior: "smooth" }); }
  }, [focusKey, focusPage]);

  const at = (e: React.PointerEvent, p: Shown): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect(), c = (n: number) => Math.min(1, Math.max(0, n));
    return toPhoto(c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height), p.rotation) as [number, number];
  };
  const box = (p: Shown, a: [number, number], b: [number, number]): Box => ({ page: p.id, x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) });
  const tool = "grid min-h-12 min-w-12 place-items-center rounded-ctl hover:bg-sage disabled:opacity-40";
  return (
    <section aria-label={label} className="panel flex min-h-0 flex-col overflow-hidden">
      <div className="flex items-center gap-1 border-b border-line px-1.5">
        <button type="button" className={tool} aria-label={t("Zoom out", "छोटा करें")} disabled={zoom <= 1} onClick={() => setZoom(Math.max(1, zoom - 0.5))}><ZoomOut size={20} aria-hidden /></button>
        <span className="w-12 text-center tabular-nums" aria-live="polite">{zoom * 100}%</span>
        <button type="button" className={tool} aria-label={t("Zoom in", "बड़ा करें")} disabled={zoom >= 4} onClick={() => setZoom(Math.min(4, zoom + 0.5))}><ZoomIn size={20} aria-hidden /></button>
        {onBoxes && <button type="button" aria-pressed={draw} className={`${tool} ml-auto !flex items-center gap-2 px-3 font-semibold ${draw ? "bg-lime" : ""}`} onClick={() => setDraw(!draw)}><ScanSearch size={20} aria-hidden />{draw ? t("Drag over the answer", "उत्तर पर खींचें") : (drawLabel ?? t("Mark the place", "जगह चिह्नित करें"))}</button>}
        {onBoxes && boxes.length > 0 && <button type="button" className={`${tool} px-3 font-semibold`} onClick={() => onBoxes([])}>{t("Clear", "मिटाएँ")}</button>}
      </div>
      <div ref={scroller} tabIndex={0} role="region" aria-label={t("Pages. Scroll to move.", "पन्ने। स्क्रॉल करें।")} className="min-h-0 flex-1 overflow-auto bg-line/40">
        <div className="grid gap-3 p-2" style={{ width: `${zoom * 100}%` }}>
          {pages.map((p, i) => {
            const side = p.rotation % 180 !== 0, ratio = p.width / p.height;
            const all = [...boxes, ...(live ? [live] : [])].filter((b) => b.page === p.id);
            return (
              <div key={p.id} data-page={p.id} className="relative overflow-hidden bg-white" style={{ aspectRatio: side ? `${p.height}/${p.width}` : `${p.width}/${p.height}`, touchAction: draw ? "none" : "auto", cursor: draw ? "crosshair" : "auto" }}
                onPointerDown={(e) => { if (!draw) return; e.currentTarget.setPointerCapture(e.pointerId); start.current = at(e, p); }}
                onPointerMove={(e) => { if (start.current) setLive(box(p, start.current, at(e, p))); }}
                onPointerCancel={() => { start.current = null; setLive(null); }}
                onPointerUp={(e) => { if (!start.current) return; const b = box(p, start.current, at(e, p)); start.current = null; setLive(null); if (b.w > 0.02 && b.h > 0.01) { onBoxes!([...boxes, b].slice(-12)); setDraw(false); } }}>
                <div className="absolute left-1/2 top-1/2" style={{ width: side ? `${ratio * 100}%` : "100%", height: side ? `${100 / ratio}%` : "100%", transform: `translate(-50%,-50%) rotate(${p.rotation}deg)` }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.src ?? `/api/pages/${p.id}`} alt={t(`Page ${i + 1} of the paper`, `कॉपी का पन्ना ${i + 1}`)} draggable={false} className="size-full select-none" />
                  {all.map((b, k) => <span key={k} data-box={b.page} aria-hidden className="absolute rounded-sm border-[3px] border-[#c98a00] bg-amber/20" style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` }} />)}
                </div>
                <span className="absolute left-2 top-2 rounded-full bg-lime px-2.5 font-semibold">{i + 1}</span>
              </div>);
          })}
        </div>
      </div>
    </section>
  );
}
