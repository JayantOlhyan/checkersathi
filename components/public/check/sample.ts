import { LINES } from "@/components/sheet";
import { toPage } from "@/lib/images";

/** Draws the made-up paper as a photo-like page, so a real model can be tried without any pupil's work. */
export async function samplePage() {
  await document.fonts.load("64px Kalam", "Q3 2x").catch(() => {});
  const c = document.createElement("canvas");
  c.width = 1500; c.height = 2000;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fbf8ee"; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "#c9d8e6"; g.lineWidth = 2;
  for (let y = 180; y < c.height; y += 100) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke(); }
  g.strokeStyle = "#e7a7a1"; g.beginPath(); g.moveTo(170, 0); g.lineTo(170, c.height); g.stroke();
  g.fillStyle = "#1d2f6f"; g.font = "64px Kalam, cursive";
  let y = 165;
  for (const q of Object.values(LINES)) {
    if (!q.head) continue;
    g.fillText(q.head, 200, y); y += 100;
    for (const r of q.rows) { g.fillText(r, 330, y); y += 100; }
    y += 50;
  }
  return toPage(c, c.width, c.height);
}
