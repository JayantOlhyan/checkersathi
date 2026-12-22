import { strToU8, zipSync } from "fflate";
import { fmt } from "./scheme";
import type { Register } from "./service";

type Cell = string | number;
/** Approved papers only, one row each. Refuses to export if the parts do not add up. */
export function table(r: Register): Cell[][] {
  const { scale } = r.scheme;
  const head = ["Roll", "Name", ...r.scheme.questions.map((q) => `${q.label} (${fmt(q.max, scale)})`), "Total", "Out of", "Percent", "Status"];
  const rows = r.rows.filter((x) => x.status === "approved").map((x) => {
    const sum = x.questions.filter((q) => q.state === "counted").reduce((n, q) => n + q.units!, 0);
    if (r.scheme.rounding === "none" ? sum !== x.total : Math.abs(sum - x.total!) >= scale) throw new Error(`Export total mismatch for roll ${x.roll}`);
    return [
      x.roll, x.name,
      ...r.scheme.questions.map((q): Cell => {
        const y = x.questions.find((z) => z.id === q.id);
        return y?.state === "excluded" ? "not counted" : y?.state === "blank" ? (q.group ? "not attempted" : 0) : y!.units! / scale;
      }),
      x.total! / scale, r.scheme.total / scale, Number(((x.total! / r.scheme.total) * 100).toFixed(1)), "Approved",
    ];
  });
  return [head, ...rows];
}

const csvCell = (c: Cell) => {
  if (typeof c === "number") return String(c);
  const safe = /^[=+\-@\t\r]/.test(c) ? `'${c}` : c;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
export const toCsv = (rows: Cell[][]) => "\ufeff" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

const esc = (s: string) =>
  // Control characters are illegal in XML 1.0.
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** A plain workbook. Text is stored as inline strings, so Excel never reads a name as a formula. */
export function toXlsx(rows: Cell[][]): Uint8Array {
  const sheet = rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) =>
    typeof c === "number" ? `<c r="${col(x)}${y + 1}"><v>${c}</v></c>`
      : `<c r="${col(x)}${y + 1}" t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`).join("")}</row>`).join("");
  const x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  return zipSync({
    "[Content_Types].xml": strToU8(`${x}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`),
    "_rels/.rels": strToU8(`${x}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    "xl/workbook.xml": strToU8(`${x}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Marks" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`${x}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": strToU8(`${x}<worksheet xmlns="${main}"><sheetData>${sheet}</sheetData></worksheet>`),
  });
}
/** Interim files say so in their name, with the number of papers still open. */
export function fileName(r: Register, ext: string) {
  const open = r.counts.unscanned + r.counts.draft + r.counts.review + r.counts.rescan;
  const base = `${r.exam.class_name}-${r.exam.title}`.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 80);
  return `${base}-${open ? `INTERIM-${open}-open` : "final"}.${ext}`;
}
