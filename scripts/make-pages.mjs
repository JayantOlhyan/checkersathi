// Draws the synthetic answer sheets used by the seed and the browser tests.
// Run: node scripts/make-pages.mjs
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
const font = readFileSync("node_modules/@fontsource/kalam/files/kalam-latin-400-normal.woff2").toString("base64");
const pages = [
  [["Q1.  3x + 2x", "=  5x"], ["Q2.  x − 4 = 9", "x = 9 + 4", "x = 13"]],
  [["Q3.  2x + 3 = 11", "2x = 11 − 3", "2x = 8", "x = 5"]],
  [["Q4.  (A)  x² − 5x + 6", "=  x² − 2x − 3x + 6", "=  x(x − 2) − 3(x − 2)", "=  (x − 2)(x − 3)"]],
];
const b = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const p = await b.newPage({ viewport: { width: 1240, height: 1754 } });
for (const [i, qs] of pages.entries()) {
  await p.setContent(`<style>@font-face{font-family:K;src:url(data:font/woff2;base64,${font})}body{margin:0;width:1240px;height:1754px;font:44px/88px K;color:#1b3a8f;background:linear-gradient(90deg,transparent 150px,#e59a92 150px,#e59a92 153px,transparent 153px),repeating-linear-gradient(180deg,transparent 0,transparent 85px,#c9d6e6 85px,#c9d6e6 88px),#fffdf6}div{padding-left:190px;white-space:pre}.h{display:flex;justify-content:space-between;padding-right:70px;margin-bottom:88px}</style>
  <div class=h><span>Sample paper</span><span>Page ${i + 1}</span></div>${qs.map((q) => q.map((l, k) => `<div>${k ? "      " : ""}${l}</div>`).join("") + "<div>&nbsp;</div>").join("")}`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `fixtures/pages/${i + 1}.jpg`, type: "jpeg", quality: 82 });
}
await p.setContent(`<div style="font:40px sans-serif;padding:60px">Synthetic two-page PDF, page 1</div><div style="break-before:page;font:40px sans-serif;padding:60px">Page 2</div>`);
await p.pdf({ path: "fixtures/two-pages.pdf", format: "A4" });
await b.close();
