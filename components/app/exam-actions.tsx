"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dialog, Field, Notice } from "@/components/ui";
import { api, explain } from "@/lib/client";
import { useT } from "@/lib/i18n";
export function ExamActions({ id, title, archived, school }: { id: string; title: string; archived: boolean; school: boolean }) {
  const t = useT();
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [ask, setAsk] = useState(false);
  const [typed, setTyped] = useState("");
  const run = async (fn: () => Promise<void>) => { setErr(null); try { await fn(); } catch (e) { setErr(explain(e, t)); } };
  return <div className="grid max-w-xl gap-6">
    {err && <Notice tone="error">{err}</Notice>}
    <div><h2 className="text-xl">{t("Reuse this scheme", "यह योजना फिर इस्तेमाल करें")}</h2><p className="my-2 text-soft">{t("Copies the questions and rows. No papers or marks are copied.", "प्रश्न और पंक्तियाँ कॉपी होती हैं। कॉपियाँ या अंक नहीं।")}</p><button type="button" className="btn btn-line" onClick={() => run(async () => { const r = await api<{ id: string }>("POST", `/api/exams/${id}/duplicate`); router.push(`/app/exams/${r.id}/setup`); })}>{t("Duplicate exam", "परीक्षा की नक़ल बनाएँ")}</button></div>
    <div><h2 className="text-xl">{archived ? t("Restore", "वापस लाएँ") : t("Archive", "संग्रहित करें")}</h2><p className="my-2 text-soft">{t("Archived exams leave your lists and keep all their marks.", "संग्रहित परीक्षा सूची से हट जाती है, पर उसके अंक बने रहते हैं।")}</p><button type="button" className="btn btn-line" onClick={() => run(async () => { await api("PATCH", `/api/exams/${id}`, { archived: !archived }); router.refresh(); })}>{archived ? t("Restore exam", "परीक्षा वापस लाएँ") : t("Archive exam", "परीक्षा संग्रहित करें")}</button></div>
    <div><h2 className="text-xl">{t("Delete", "हटाएँ")}</h2><p className="my-2 text-soft">{school ? t("Works only while nothing in it has been marked. Marked papers are school records: archive the exam, and after 30 days the principal can erase it.", "यह तभी चलेगा जब इसमें कुछ जाँचा न गया हो। जाँची हुई कॉपियाँ स्कूल का रिकॉर्ड हैं: परीक्षा संग्रहित करें, 30 दिन बाद प्रधानाचार्य उसे मिटा सकते हैं।") : t("Removes every page photo, mark and approval in this exam. This can’t be undone.", "इस परीक्षा की हर फ़ोटो, अंक और स्वीकृति हट जाएगी। इसे वापस नहीं लाया जा सकता।")}</p><button type="button" className="btn btn-danger" onClick={() => setAsk(true)}>{t("Delete exam", "परीक्षा हटाएँ")}</button></div>
    <Dialog open={ask} onClose={() => setAsk(false)} title={t("Delete this exam?", "यह परीक्षा हटाएँ?")}>
      <Field label={t(`Type “${title}” to confirm`, `पक्का करने के लिए “${title}” लिखें`)}>{(p) => <input {...p} className="field" value={typed} onChange={(e) => setTyped(e.target.value)} />}</Field>
      <div className="flex gap-3"><button type="button" className="btn btn-danger" disabled={typed.trim() !== title} onClick={() => run(async () => { await api("DELETE", `/api/exams/${id}`, { title: typed }); router.push("/app/exams"); router.refresh(); })}>{t("Delete for good", "हमेशा के लिए हटाएँ")}</button><button type="button" className="btn btn-quiet" onClick={() => setAsk(false)}>{t("Cancel", "रद्द करें")}</button></div>
    </Dialog>
  </div>;
}
