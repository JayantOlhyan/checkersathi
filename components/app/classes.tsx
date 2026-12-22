"use client";
import { Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Dialog, Field, Notice, Spinner } from "@/components/ui";
import { api, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";
import { guessColumns, parseCsv } from "@/lib/csv";
import type { Student } from "@/lib/service";
import { normRoll } from "@/lib/util";

export function NewClass() {
  const t = useT();
  const router = useRouter();
  const [f, setF] = useState({ name: "", section: "", subject: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="panel grid gap-4 p-5 sm:grid-cols-[1fr_8rem_1fr_auto] sm:items-end" onSubmit={async (e) => {
      e.preventDefault();
      if (!f.name.trim()) return setErr(t("Enter the class name.", "कक्षा का नाम लिखें।"));
      setBusy(true); setErr(null);
      try { const c = await api<{ id: string }>("POST", "/api/classes", f); router.push(`/app/classes/${c.id}`); router.refresh(); } catch (x) { setErr(explain(x, t)); setBusy(false); }
    }}>
      <Field label={t("Class", "कक्षा")}>{(p) => <input {...p} className="field" maxLength={40} placeholder={t("Class 8", "कक्षा 8")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />}</Field>
      <Field label={t("Section", "अनुभाग")}>{(p) => <input {...p} className="field" maxLength={20} placeholder="A" value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} />}</Field>
      <Field label={t("Subject", "विषय")}>{(p) => <input {...p} className="field" maxLength={60} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />}</Field>
      <button className="btn btn-primary" disabled={busy}>{busy && <Spinner />}{t("Add class", "कक्षा जोड़ें")}</button>
      {err && <div className="sm:col-span-4"><Notice tone="error">{err}</Notice></div>}
    </form>
  );
}

type Draft = { rows: string[][]; roll: number; name: number; header: boolean };
export function Roster({ classId, students, edit }: { classId: string; students: Student[]; edit: boolean }) {
  const t = useT();
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [upto, setUpto] = useState("30");
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState<Student | null>(null);

  const list = draft ? draft.rows.slice(draft.header ? 1 : 0).map((r) => ({ roll: (r[draft.roll] ?? "").trim(), name: draft.name < 0 ? "" : (r[draft.name] ?? "").trim() })).filter((r) => r.roll) : [];
  const rolls = list.map((r) => normRoll(r.roll));
  const dups = [...new Set(rolls.filter((r, i) => rolls.indexOf(r) !== i))];
  const known = new Set(students.map((s) => s.roll));
  const updates = rolls.filter((r) => known.has(r)).length;

  async function commit(rows: { roll: string; name: string }[]) {
    setBusy(true); setErr(null);
    try { const r = await api<{ count: number }>("POST", `/api/classes/${classId}/roster`, { students: rows }); setDraft(null); setDone(t(`${r.count} pupils saved.`, `${r.count} विद्यार्थी सहेजे गए।`)); router.refresh(); }
    catch (x) { setErr(explain(x, t)); }
    setBusy(false);
  }
  return (
    <div className="grid gap-6">
      {err && <Notice tone="error">{err}</Notice>}
      {done && !err && <Notice tone="ok">{done}</Notice>}
      {!draft && edit && <div className="grid gap-4 sm:grid-cols-2">
        <form className="panel grid content-start gap-3 p-5" onSubmit={(e) => { e.preventDefault(); const n = Number(upto); if (!Number.isInteger(n) || n < 1 || n > 200) return setErr(t("Enter a number from 1 to 200.", "1 से 200 के बीच संख्या लिखें।")); const add = Array.from({ length: n }, (_, i) => ({ roll: String(i + 1), name: "" })).filter((r) => !known.has(normRoll(r.roll))); if (add.length) commit(add); else setDone(t("Those rolls are already in the class.", "ये रोल पहले से कक्षा में हैं।")); }}>
          <h2 className="text-xl">{t("Roll numbers only", "केवल रोल नंबर")}</h2>
          <Field label={t("Rolls 1 to", "रोल 1 से")} hint={t("Fastest, and no names are stored.", "सबसे तेज़, और कोई नाम नहीं रखा जाता।")}>{(p) => <input {...p} className="field w-32" inputMode="numeric" value={upto} onChange={(e) => setUpto(e.target.value)} />}</Field>
          <button className="btn btn-primary justify-self-start" disabled={busy}>{t("Add rolls", "रोल जोड़ें")}</button>
        </form>
        <div className="panel grid content-start gap-3 p-5">
          <h2 className="text-xl">{t("Import a CSV file", "CSV फ़ाइल से जोड़ें")}</h2>
          <p className="text-soft">{t("In Excel, choose Save As, then CSV UTF-8. You will see a preview before anything is saved.", "Excel में ‘Save As’ से ‘CSV UTF-8’ चुनें। सहेजने से पहले आपको झलक दिखेगी।")}</p>
          <input ref={file} type="file" accept=".csv,text/csv" className="sr-only" tabIndex={-1} aria-hidden onChange={async (e) => {
            const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
            setErr(null); setDone(null);
            const rows = parseCsv(await f.text());
            if (!rows.length || f.size > 500_000) return setErr(t("That file is empty or too large.", "यह फ़ाइल ख़ाली है या बहुत बड़ी है।"));
            setDraft({ rows, ...guessColumns(rows) });
          }} />
          <button type="button" className="btn btn-line justify-self-start" onClick={() => file.current!.click()}><Upload size={18} aria-hidden />{t("Choose file", "फ़ाइल चुनें")}</button>
        </div>
      </div>}
      {draft && <section aria-labelledby="pv" className="panel grid gap-4 p-5">
        <h2 id="pv" className="text-xl">{t("Check before saving", "सहेजने से पहले देखें")}</h2>
        <div className="flex flex-wrap gap-4">
          <Field label={t("Roll number column", "रोल नंबर का कॉलम")}>{(p) => <select {...p} className="field" value={draft.roll} onChange={(e) => setDraft({ ...draft, roll: Number(e.target.value) })}>{draft.rows[0].map((c, i) => <option key={i} value={i}>{draft.header ? c || i + 1 : `${i + 1}: ${c}`}</option>)}</select>}</Field>
          <Field label={t("Name column", "नाम का कॉलम")}>{(p) => <select {...p} className="field" value={draft.name} onChange={(e) => setDraft({ ...draft, name: Number(e.target.value) })}><option value={-1}>{t("Don’t store names", "नाम न रखें")}</option>{draft.rows[0].map((c, i) => <option key={i} value={i}>{draft.header ? c || i + 1 : `${i + 1}: ${c}`}</option>)}</select>}</Field>
          <label className="flex min-h-12 items-center gap-2 self-end"><input type="checkbox" className="size-5 accent-action" checked={draft.header} onChange={(e) => setDraft({ ...draft, header: e.target.checked })} />{t("First row is a heading", "पहली पंक्ति शीर्षक है")}</label>
        </div>
        <div className="max-h-72 overflow-auto rounded-ctl border border-line" tabIndex={0} role="region" aria-label={t("Preview", "झलक")}><table className="w-full text-left"><thead className="sticky top-0 bg-sage"><tr><th className="px-4 py-2">{t("Roll", "रोल")}</th><th className="px-4 py-2">{t("Name", "नाम")}</th></tr></thead>
          <tbody>{list.map((r, i) => <tr key={i} className={`border-t border-line ${dups.includes(rolls[i]) ? "bg-amber/50" : ""}`}><td className="px-4 py-2 tabular-nums">{rolls[i]}{dups.includes(rolls[i]) && ` (${t("repeated", "दोहराया")})`}</td><td className="px-4 py-2">{r.name}</td></tr>)}</tbody></table></div>
        {dups.length > 0 && <Notice tone="warn">{t(`Rolls ${dups.join(", ")} appear more than once. Fix the file or pick another column.`, `रोल ${dups.join(", ")} एक से ज़्यादा बार हैं। फ़ाइल ठीक करें या दूसरा कॉलम चुनें।`)}</Notice>}
        <p className="text-soft">{t(`${list.length - updates} new, ${updates} already in the class. Pupils missing from the file are not removed.`, `${list.length - updates} नए, ${updates} पहले से कक्षा में। जो फ़ाइल में नहीं हैं उन्हें हटाया नहीं जाएगा।`)}</p>
        <div className="flex flex-wrap gap-3"><button type="button" className="btn btn-primary" disabled={busy || !list.length || dups.length > 0 || list.length > 500} onClick={() => commit(list)}>{busy && <Spinner />}{t(`Save ${list.length} pupils`, `${list.length} विद्यार्थी सहेजें`)}</button><button type="button" className="btn btn-quiet" onClick={() => setDraft(null)}>{t("Cancel", "रद्द करें")}</button></div>
      </section>}
      {students.length > 0 && <section aria-labelledby="rl"><h2 id="rl" className="mb-2 text-xl">{t(`${students.length} pupils`, `${students.length} विद्यार्थी`)}</h2>
        <ul className="divide-y divide-line border-y border-line">{students.map((s) => <li key={s.id} className="flex min-h-12 items-center gap-4"><span className="w-14 font-semibold tabular-nums">{s.roll}</span><span className="min-w-0 flex-1 truncate">{s.name || <span className="text-soft">{t("No name stored", "नाम नहीं रखा")}</span>}</span>
          {edit && <button type="button" className="grid size-12 place-items-center rounded-ctl hover:bg-sage" aria-label={t(`Remove roll ${s.roll}`, `रोल ${s.roll} हटाएँ`)} onClick={() => setGone(s)}><Trash2 size={18} aria-hidden /></button>}</li>)}</ul></section>}
      <Dialog open={!!gone} onClose={() => setGone(null)} title={t(`Remove roll ${gone?.roll}?`, `रोल ${gone?.roll} हटाएँ?`)}>
        <p>{t("They leave the class list. Papers already scanned for this roll stay in their exams.", "वे कक्षा सूची से हट जाएँगे। इस रोल की स्कैन हो चुकी कॉपियाँ परीक्षाओं में रहेंगी।")}</p>
        <div className="flex gap-3"><button type="button" className="btn btn-danger" onClick={async () => { try { await api("DELETE", `/api/classes/${classId}/roster`, { student_id: gone!.id }); router.refresh(); } catch (x) { setErr(explain(x, t)); } setGone(null); }}>{t("Remove", "हटाएँ")}</button><button type="button" className="btn btn-quiet" onClick={() => setGone(null)}>{t("Keep", "रहने दें")}</button></div>
      </Dialog>
    </div>
  );
}
