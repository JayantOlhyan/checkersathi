"use client";
export type Local = { id: string; blob: Blob; url: string; sha: string; width: number; height: number; warnings: string[] };
const SIDE = 2400, MAX = 3_800_000;

/** Rough checks on a small copy. They only warn. Thresholds are not calibrated on real phones yet. */
function warningsFor(src: CanvasImageSource, w: number, h: number) {
  const k = Math.min(1, 480 / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(src, 0, 0, c.width, c.height);
  const p = g.getImageData(0, 0, c.width, c.height).data;
  const L = new Float32Array(c.width * c.height);
  let sum = 0;
  for (let i = 0; i < L.length; i++) sum += L[i] = 0.299 * p[i * 4] + 0.587 * p[i * 4 + 1] + 0.114 * p[i * 4 + 2];
  let n = 0, m = 0, v = 0;
  for (let y = 1; y < c.height - 1; y++) for (let x = 1; x < c.width - 1; x++) {
    const i = y * c.width + x, d = L[i - 1] + L[i + 1] + L[i - c.width] + L[i + c.width] - 4 * L[i];
    n++; const o = d - m; m += o / n; v += o * (d - m);
  }
  const out: string[] = [];
  if (Math.max(w, h) < 1000) out.push("small");
  if (sum / L.length < 70) out.push("dark");
  if (v / n < 25) out.push("blurry");
  return out;
}
const toBlob = (c: HTMLCanvasElement, q: number) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("encode"))), "image/jpeg", q));

/** Redraws a picture as a JPEG. That fixes orientation and drops location and camera data. */
export async function toPage(src: CanvasImageSource, w: number, h: number): Promise<Local> {
  if (!w || !h) throw new Error("empty");
  const k = Math.min(1, SIDE / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  g.imageSmoothingQuality = "high";
  g.drawImage(src, 0, 0, c.width, c.height);
  let blob = await toBlob(c, 0.88);
  if (blob.size > MAX) blob = await toBlob(c, 0.72);
  const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer()))].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { id: crypto.randomUUID(), blob, url: URL.createObjectURL(blob), sha, width: c.width, height: c.height, warnings: warningsFor(c, c.width, c.height) };
}
export async function fromImage(f: File) {
  if (f.size > 40_000_000) throw new Error("large");
  const b = await createImageBitmap(f, { imageOrientation: "from-image" });
  try { return await toPage(b, b.width, b.height); } finally { b.close(); }
}
/** pdf.js is loaded only when a PDF is chosen, and parses in its own worker. */
export async function fromPdf(f: File, room: number, onPage: (p: Local) => void) {
  if (f.size > 60_000_000) throw new Error("large");
  const head = new TextDecoder("latin1").decode(await f.slice(0, 1024).arrayBuffer());
  if (!head.includes("%PDF-")) throw new Error("pdf");
  const pdfjs = await import("pdfjs-dist");
  const port = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
  const worker = pdfjs.PDFWorker.create({ port });
  const task = pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()), worker, enableXfa: false, isEvalSupported: false } as Parameters<typeof pdfjs.getDocument>[0]);
  try {
    // Without this, a password-protected file would wait for a prompt we never show.
    task.onPassword = () => { void task.destroy(); };
    const doc = await task.promise;
    if (doc.numPages > room) throw new Error("pages");
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(4, 2000 / Math.max(base.width, base.height)) });
      const c = document.createElement("canvas");
      c.width = Math.round(viewport.width); c.height = Math.round(viewport.height);
      await page.render({ canvas: c, viewport, background: "#fff" }).promise;
      onPage(await toPage(c, c.width, c.height));
    }
  } finally { await task.destroy().catch(() => {}); worker.destroy(); port.terminate(); }
}

/** Redraws a page after a change. The old one stays usable until its owner drops it. */
async function redraw(l: Local, w: number, h: number, paint: (g: CanvasRenderingContext2D, b: ImageBitmap) => void): Promise<Local> {
  const b = await createImageBitmap(l.blob);
  try {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    paint(c.getContext("2d")!, b);
    return await toPage(c, w, h);
  } finally { b.close(); }
}
export const turn = (l: Local) => redraw(l, l.height, l.width, (g, b) => { g.translate(l.height, 0); g.rotate(Math.PI / 2); g.drawImage(b, 0, 0); });
/** Paints over the chosen places. The covered pixels are gone from the copy, not hidden behind a layer. */
export const cover = (l: Local, boxes: { x: number; y: number; w: number; h: number }[]) => redraw(l, l.width, l.height, (g, b) => {
  g.drawImage(b, 0, 0); g.fillStyle = "#222";
  for (const x of boxes) g.fillRect(Math.floor(x.x * l.width), Math.floor(x.y * l.height), Math.ceil(x.w * l.width), Math.ceil(x.h * l.height));
});

const base64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok((r.result as string).split(",")[1]); r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});
/** Pages as base64, made smaller together when they would not fit in one request of `max` characters. */
export async function forSending(pages: Local[], max: number): Promise<string[]> {
  if (pages.reduce((n, p) => n + p.blob.size, 0) * 1.34 < max) return Promise.all(pages.map((p) => base64(p.blob)));
  return Promise.all(pages.map(async (p) => {
    const k = Math.min(1, 1800 / Math.max(p.width, p.height)), b = await createImageBitmap(p.blob);
    try {
      const c = document.createElement("canvas");
      c.width = Math.round(p.width * k); c.height = Math.round(p.height * k);
      c.getContext("2d")!.drawImage(b, 0, 0, c.width, c.height);
      return await base64(await toBlob(c, 0.8));
    } finally { b.close(); }
  }));
}
