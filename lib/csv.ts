/** RFC 4180 quotes, plus comma, semicolon or tab, whichever the first line uses most. */
export function parseCsv(input: string): string[][] {
  const s = input.replace(/^\ufeff/, "");
  const line = s.split(/\r?\n/, 1)[0];
  const sep = [",", ";", "\t"].sort((a, b) => line.split(b).length - line.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c;
    } else if (c === '"' && cell === "") quoted = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
export function guessColumns(rows: string[][]) {
  const head = rows[0].map((c) => c.trim().toLowerCase());
  const roll = head.findIndex((c) => /roll|रोल|अनुक्रमांक|^s\.? ?no|^sr/.test(c));
  const name = head.findIndex((c) => /name|नाम/.test(c));
  const header = roll >= 0 || name >= 0;
  return { header, roll: Math.max(0, roll), name: name >= 0 ? name : !header && rows[0].length > 1 ? 1 : -1 };
}
