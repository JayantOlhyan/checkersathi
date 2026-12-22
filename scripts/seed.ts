/** Fills a demo account with synthetic data: npm run seed [email]. No real pupils, no real papers. */
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import { openSession, userFor } from "../lib/auth-core";
import { asSystem, db } from "../lib/db";
import { SAMPLE_SCHEME, sampleDecisions } from "../lib/sample";
import * as S from "../lib/service";

async function main() {
  if (process.env.DATABASE_URL && !process.argv.includes("--remote")) throw new Error("DATABASE_URL is set. Add --remote if you really want demo data there.");
  const email = process.argv.slice(2).find((a) => a.includes("@"))?.toLowerCase() ?? "demo@checkersathi.test";
  const user = (await userFor(await openSession(email, "seed", true)))!;
  if (!user.space) throw new Error("This account has no private workspace.");
  const u = { id: user.id, ws: user.space.id };
  if ((await S.listClasses(u)).length) { console.log(`${email} already has data. Nothing changed.`); return; }
  await asSystem((q) => q(`update checker.users set name = 'Meera', onboarded_at = now(), onboarding = '{"step":3,"increment":1}' where id = $1`, [u.id]));
  const cls = await S.createClass(u, { name: "Class 8", section: "A", subject: "Mathematics" });
  await S.importRoster(u, cls.id, { students: Array.from({ length: 30 }, (_, i) => ({ roll: String(i + 1), name: "" })) });
  const exam = await S.createExam(u, { class_id: cls.id, title: "Algebra", subject: "Mathematics", set_label: "A", medium: "en", exam_date: "2026-12-18", scheme: SAMPLE_SCHEME });
  await S.publishExam(u, exam.id, { revision: 1, confirm: false });
  const jpgs = [1, 2, 3].map((n) => fs.readFileSync(`fixtures/pages/${n}.jpg`));
  const plan: Record<number, string> = {};
  for (let i = 1; i <= 12; i++) plan[i] = "approved";
  for (let i = 13; i <= 16; i++) plan[i] = "review";
  plan[17] = plan[18] = "draft"; plan[19] = "rescan"; plan[20] = "absent";
  for (const [roll, what] of Object.entries(plan)) {
    const a = await S.openAttempt(u, { exam_id: exam.id, roll, as: what === "absent" ? "absent" : "scan", replace_absent: false });
    if (what === "absent" || what === "draft") continue;
    const pages = [];
    for (const b of jpgs) { const id = randomUUID(); await S.putPage(u, a.id, id, b, createHash("sha256").update(b).digest("hex")); pages.push({ id, rotation: 0 as const, crop: null, warnings: [] }); }
    let { revision } = await S.commitPages(u, a.id, { revision: a.revision, pages });
    if (what === "rescan") await S.patchAttempt(u, a.id, { action: "rescan", revision, note: "Page 2 is cut off at the bottom" });
    if (what === "approved") {
      for (const [k, decision] of Object.entries(sampleDecisions(Number(roll) % 3 === 0))) revision = (await S.saveDecision(u, a.id, k, { revision, decision, note: "", evidence: [] })).revision;
      await S.approveAttempt(u, a.id, { revision, identity_confirmed: true });
    }
  }
  console.log(`Demo data is ready. Start the app and sign in as ${email}. The code appears in this terminal.`);
}
main().then(async () => (await db()).close()).then(() => process.exit(0), (e) => { console.error(e.message); process.exit(1); });
