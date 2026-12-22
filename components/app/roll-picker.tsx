"use client";
import { Camera } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog, Field, Notice, Spinner, StatusChip } from "@/components/ui";
import { api, ApiError, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";
import type { RegisterRow } from "@/lib/service";
import { normRoll } from "@/lib/util";

export function RollPicker({ examId, rows, preset }: { examId: string; rows: RegisterRow[]; preset?: string }) {
  const t = useT();
  const router = useRouter();
  const left = rows.filter((r) => r.status === "unscanned");
  const [roll, setRoll] = useState(preset ?? left[0]?.roll ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [absent, setAbsent] = useState<string | null>(null);
  const [exists, setExists] = useState<{ id: string; roll: string; status: string } | null>(null);
  const [undo, setUndo] = useState<{ id: string; roll: string } | null>(null);
  const pupil = rows.find((r) => r.roll === normRoll(roll));

  async function open(replace_absent = false) {
    if (!roll.trim()) return setErr(t("Enter a roll number.", "रोल नंबर लिखें।"));
    setBusy(true); setErr(null);
    try {
      const r = await api<{ id: string; roll: string; status: string; existing: boolean }>("POST", "/api/attempts", { exam_id: examId, roll, as: "scan", replace_absent });
      if (r.existing && r.status !== "draft") setExists(r); else { router.push(`/app/scripts/${r.id}/pages`); return; }
    } catch (e) { if (e instanceof ApiError && e.code === "marked_absent") setAbsent(roll); else setErr(explain(e, t)); }
    setBusy(false);
  }
  async function mark(as: "absent" | "exempt") {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ id: string; roll: string }>("POST", "/api/attempts", { exam_id: examId, roll, as });
      setUndo(r); setRoll(left.find((x) => x.roll !== r.roll)?.roll ?? ""); router.refresh();
    } catch (e) { setErr(explain(e, t)); }
    setBusy(false);
  }
  return (
    <div className="grid gap-8 lg:grid-cols-[24rem_1fr] lg:gap-12">
      <form className="panel grid content-start gap-4 p-5 lg:self-start" onSubmit={(e) => { e.preventDefault(); open(); }}>
        <Field label={t("Roll number", "रोल नंबर")} error={err} hint={pupil?.name || (left.length ? t(`${left.length} left to scan`, `${left.length} स्कैन बाकी`) : t("Every student on the list is done. You can still type a roll.", "सूची के सभी विद्यार्थी हो गए। फिर भी रोल लिख सकते हैं।"))}>
          {(p) => <input {...p} className="field font-display text-3xl font-semibold tabular-nums" maxLength={30} value={roll} onChange={(e) => { setRoll(e.target.value); setErr(null); }} />}</Field>
        <button className="btn btn-primary" disabled={busy}>{busy ? <Spinner /> : <Camera size={20} aria-hidden />}{t(`Scan roll ${normRoll(roll) || "…"}`, `रोल ${normRoll(roll) || "…"} स्कैन करें`)}</button>
        <div className="flex justify-between"><button type="button" className="btn btn-quiet" disabled={busy || !roll.trim()} onClick={() => mark("absent")}>{t("Mark absent", "अनुपस्थित लगाएँ")}</button><button type="button" className="btn btn-quiet" disabled={busy || !roll.trim()} onClick={() => mark("exempt")}>{t("Mark exempt", "छूट दें")}</button></div>
        {undo && <Notice action={<button type="button" className="btn btn-quiet" onClick={async () => { try { await api("DELETE", `/api/attempts/${undo.id}`); setRoll(undo.roll); setUndo(null); router.refresh(); } catch (e) { setErr(explain(e, t)); } }}>{t("Undo", "वापस लें")}</button>}>{t(`Roll ${undo.roll} saved.`, `रोल ${undo.roll} सहेजा गया।`)}</Notice>}
      </form>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] content-start gap-2" aria-label={t("Students", "विद्यार्थी")}>
        {rows.map((r) => <li key={r.roll} className="min-w-0 [&_button>span:last-child]:whitespace-normal"><button type="button" aria-pressed={normRoll(roll) === r.roll} onClick={() => { setRoll(r.roll); setErr(null); scrollTo({ top: 0 }); }} className={`grid min-h-20 w-full grid-cols-[minmax(0,1fr)] content-between justify-items-start gap-1 rounded-ctl border p-3 text-left ${normRoll(roll) === r.roll ? "border-forest bg-sage" : "border-line bg-surface hover:bg-sage"}`}>
          <span className="w-full truncate"><strong className="tabular-nums">{r.roll}</strong> {r.name}</span>{r.status === "unscanned" ? <span className="text-[.95rem] text-soft">{t("Not scanned", "स्कैन बाकी")}</span> : <StatusChip status={r.status} />}</button></li>)}
      </ul>
      <Dialog open={!!absent} onClose={() => setAbsent(null)} title={t("This roll is marked absent or exempt", "यह रोल अनुपस्थित या छूट में है")}><p>{t("Scanning a paper will replace that.", "कॉपी स्कैन करने पर वह हट जाएगा।")}</p><div className="flex gap-3"><button type="button" className="btn btn-primary" onClick={() => { setAbsent(null); open(true); }}>{t("Scan the paper", "कॉपी स्कैन करें")}</button><button type="button" className="btn btn-quiet" onClick={() => setAbsent(null)}>{t("Cancel", "रद्द करें")}</button></div></Dialog>
      <Dialog open={!!exists} onClose={() => setExists(null)} title={t(`Roll ${exists?.roll} already has a paper`, `रोल ${exists?.roll} की कॉपी पहले से है`)}><p>{t("Check the roll number. Two papers are never merged.", "रोल नंबर जाँच लें। दो कॉपियाँ कभी नहीं मिलाई जातीं।")}</p><div className="flex flex-wrap gap-3"><Link className="btn btn-primary" href={exists ? (exists.status === "rescan" ? `/app/scripts/${exists.id}/pages` : `/app/scripts/${exists.id}`) : "#"}>{t("Open that paper", "वह कॉपी खोलें")}</Link><button type="button" className="btn btn-quiet" onClick={() => setExists(null)}>{t("Change roll", "रोल बदलें")}</button></div></Dialog>
    </div>
  );
}
