import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { asSystem, asUser } from "@/lib/db";
import { checkCode, requestCode, safePath } from "@/lib/auth-core";
import { fileName, table, toCsv, toXlsx } from "@/lib/export";
import { SAMPLE_SCHEME, sampleDecisions } from "@/lib/sample";
import type { Principal } from "@/lib/access";
import * as S from "@/lib/service";
import { fakeJpeg, teacher } from "./helpers";

process.env.CHECKER_DB = "memory";
// Tests create and delete accounts, so they never touch DATABASE_URL. Point TEST_DATABASE_URL at a throwaway database instead.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "";
const bad = (code: string) => expect.objectContaining({ code });

let me: Principal, other: Principal, classId: string, examId: string;
const mkExam = async (u: Principal, c: string, title = "Algebra") => {
  const e = await S.createExam(u, { class_id: c, title, subject: "Mathematics", set_label: "A", medium: "en", exam_date: "2026-12-20", scheme: SAMPLE_SCHEME });
  await S.publishExam(u, e.id, { revision: 1, confirm: false });
  return e.id;
};
const scan = async (u: Principal, exam: string, roll: string, n = 1) => {
  const a = await S.openAttempt(u, { exam_id: exam, roll, as: "scan", replace_absent: false });
  const pages = Array.from({ length: n }, () => fakeJpeg());
  for (const p of pages) await S.putPage(u, a.id, p.id, p.bytes, p.sha);
  const r = await S.commitPages(u, a.id, { revision: a.revision, pages: pages.map((p) => ({ id: p.id, rotation: 0 as const, crop: null, warnings: [] })) });
  return { id: a.id, revision: r.revision, pages };
};
const markAll = async (u: Principal, a: { id: string; revision: number }, fixed = false) => {
  let rev = a.revision;
  for (const [k, decision] of Object.entries(sampleDecisions(fixed)))
    rev = (await S.saveDecision(u, a.id, k, { revision: rev, decision, note: "", evidence: [] })).revision;
  return rev;
};

beforeAll(async () => {
  me = await teacher(); other = await teacher();
  classId = (await S.createClass(me, { name: "Class 8", section: "A", subject: "Mathematics" })).id;
  await S.importRoster(me, classId, { students: Array.from({ length: 30 }, (_, i) => ({ roll: String(i + 1), name: i === 6 ? "=SUM(A1)" : i === 7 ? "आरव शर्मा" : `Pupil ${i + 1}` })) });
  examId = await mkExam(me, classId);
});

describe("scan to register", () => {
  it("roll 07 goes 9/10, reopens, then 10/10", async () => {
    const a = await scan(me, examId, "7", 3);
    await expect(S.approveAttempt(me, a.id, { revision: a.revision, identity_confirmed: true })).rejects.toEqual(bad("unresolved"));
    const rev = await markAll(me, a);
    expect((await S.approveAttempt(me, a.id, { revision: rev, identity_confirmed: true })).total).toBe(9);
    expect((await S.approveAttempt(me, a.id, { revision: rev, identity_confirmed: true })).already).toBe(true);
    await expect(S.saveDecision(me, a.id, "Q3", { revision: rev + 1, decision: sampleDecisions(true).Q3, note: "", evidence: [] })).rejects.toEqual(bad("locked"));
    const r = await S.reopenAttempt(me, a.id, { reason: "Misread the last line" });
    expect((await S.getRegister(me, examId)).rows.find((x) => x.roll === "07")).toMatchObject({ status: "review", total: null });
    const r2 = await S.saveDecision(me, a.id, "Q3", { revision: r.revision, decision: sampleDecisions(true).Q3, note: "", evidence: [] });
    expect((await S.approveAttempt(me, a.id, { revision: r2.revision, identity_confirmed: true })).total).toBe(10);
    const all = await asSystem((q) => q("select superseded_at from checker.approvals where attempt_id=$1", [a.id]));
    expect(all.filter((x) => x.superseded_at === null)).toHaveLength(1);
    expect(all).toHaveLength(2);
  });
  it("two approvals at once make one record", async () => {
    const a = await scan(me, examId, "8");
    const rev = await markAll(me, a);
    await Promise.all([1, 2, 3].map(() => S.approveAttempt(me, a.id, { revision: rev, identity_confirmed: true })));
    expect(await asSystem((q) => q("select 1 from checker.approvals where attempt_id=$1", [a.id]))).toHaveLength(1);
  });
  it("same roll opens the same paper", async () => {
    const a = await S.openAttempt(me, { exam_id: examId, roll: "009", as: "scan", replace_absent: false });
    const b = await S.openAttempt(me, { exam_id: examId, roll: "9", as: "scan", replace_absent: false });
    expect(b).toMatchObject({ id: a.id, existing: true, roll: "09" });
  });
  it("absent is not zero, and does not enter the average", async () => {
    await S.openAttempt(me, { exam_id: examId, roll: "10", as: "absent", replace_absent: false });
    await expect(S.openAttempt(me, { exam_id: examId, roll: "10", as: "scan", replace_absent: false })).rejects.toEqual(bad("marked_absent"));
    const r = await S.getRegister(me, examId);
    expect(r.counts).toMatchObject({ approved: 2, absent: 1, draft: 1, unscanned: 26, total: 30 });
    expect(r.average).toBe(9.5);
    expect(r.rows.find((x) => x.roll === "10")!.total).toBeNull();
  });
  it("29 approved and one absent stays 29 and one", async () => {
    const e = await mkExam(me, classId, "Full class");
    await S.openAttempt(me, { exam_id: e, roll: "30", as: "absent", replace_absent: false });
    for (let i = 1; i <= 29; i++) {
      const a = await scan(me, e, String(i));
      await S.approveAttempt(me, a.id, { revision: await markAll(me, a), identity_confirmed: true });
    }
    const r = await S.getRegister(me, e);
    expect(r.counts).toMatchObject({ approved: 29, absent: 1, total: 30, unscanned: 0 });
    expect(table(r)).toHaveLength(30);
    expect(fileName(r, "csv")).toMatch(/-final\.csv$/);
  });
});

describe("pages", () => {
  it("retrying an upload is harmless, changed bytes are refused", async () => {
    const a = await S.openAttempt(me, { exam_id: examId, roll: "11", as: "scan", replace_absent: false });
    const p = fakeJpeg(), other = fakeJpeg();
    await S.putPage(me, a.id, p.id, p.bytes, p.sha);
    await S.putPage(me, a.id, p.id, p.bytes, p.sha);
    await expect(S.putPage(me, a.id, p.id, other.bytes, other.sha)).rejects.toEqual(bad("page_conflict"));
    expect(() => S.putPage(me, a.id, randomUUID(), p.bytes, other.sha)).toThrow("hash_mismatch");
    expect(() => S.putPage(me, a.id, randomUUID(), Buffer.from("%PDF-1.7".padEnd(200)), p.sha)).toThrow("not_an_image");
    const m = { revision: a.revision, pages: [{ id: p.id, rotation: 0 as const, crop: null, warnings: [] }] };
    await expect(S.commitPages(me, a.id, { ...m, pages: [...m.pages, { ...m.pages[0], id: other.id }] })).rejects.toEqual(bad("missing_pages"));
    const r = await S.commitPages(me, a.id, m);
    expect(await S.commitPages(me, a.id, m)).toEqual(r);
  });
  it("another pupil's page is never accepted", async () => {
    const a = await scan(me, examId, "12"), b = await scan(me, examId, "13");
    await expect(S.commitPages(me, b.id, { revision: b.revision, pages: [{ id: a.pages[0].id, rotation: 0, crop: null, warnings: [] }] })).rejects.toEqual(bad("missing_pages"));
    await expect(S.saveDecision(me, b.id, "Q1", { revision: b.revision, decision: sampleDecisions().Q1, note: "", evidence: [{ page: a.pages[0].id, x: 0, y: 0, w: 1, h: 1 }] })).rejects.toEqual(bad("wrong_page"));
  });
  it("adding a page asks for confirmations again but keeps the marks", async () => {
    const a = await scan(me, examId, "14");
    const rev = await markAll(me, a);
    const p = fakeJpeg();
    await S.putPage(me, a.id, p.id, p.bytes, p.sha);
    await S.commitPages(me, a.id, { revision: rev, pages: [a.pages[0], p].map((x) => ({ id: x.id, rotation: 0 as const, crop: null, warnings: [] })) });
    const v = await S.getAttempt(me, a.id);
    expect(v.decisions.Q3).toMatchObject({ confirmed: false, marks: { isolate: 1 } });
  });
  it("stored bytes and published versions cannot be changed", async () => {
    await expect(asSystem((q) => q("update checker.page_blobs set bytes = 'x'"))).rejects.toThrow(/immutable/);
    await expect(asSystem((q) => q("update checker.exam_versions set scheme = '{}'"))).rejects.toThrow(/immutable/);
  });
});

describe("scheme versions", () => {
  it("warns first, then resets only what changed", async () => {
    const e = await mkExam(me, classId, "Versions");
    const a = await scan(me, e, "1");
    await S.approveAttempt(me, a.id, { revision: await markAll(me, a), identity_confirmed: true });
    const scheme = structuredClone(SAMPLE_SCHEME);
    scheme.questions[2].criteria[2].text = "x = 4 with a check";
    const { revision } = await S.updateExam(me, e, { title: "Versions", subject: "", set_label: "A", medium: "en", exam_date: null, scheme, revision: 1 });
    await expect(S.updateExam(me, e, { title: "Late", subject: "", set_label: "A", medium: "en", exam_date: null, scheme, revision: 1 })).rejects.toEqual(bad("stale"));
    await expect(S.publishExam(me, e, { revision, confirm: false })).rejects.toMatchObject({ code: "affects_papers", data: { papers: 1, approved: 1, questions: ["Q3"] } });
    expect(await S.publishExam(me, e, { revision, confirm: true })).toEqual({ version: 2 });
    const v = await S.getAttempt(me, a.id);
    expect(v).toMatchObject({ version: 2, status: "review", approval: null });
    expect(v.decisions.Q3).toBeUndefined();
    expect(v.decisions.Q1.confirmed).toBe(true);
  });
  it("refuses a scheme that does not add up", async () => {
    const e = await S.createExam(me, { class_id: classId, title: "Bad", subject: "", set_label: "A", medium: "en", exam_date: null, scheme: { ...SAMPLE_SCHEME, total: 12 } });
    await expect(S.publishExam(me, e.id, { revision: 1, confirm: false })).rejects.toEqual(bad("scheme_invalid"));
    await expect(S.openAttempt(me, { exam_id: e.id, roll: "1", as: "scan", replace_absent: false })).rejects.toEqual(bad("exam_not_ready"));
  });
});

describe("another teacher", () => {
  it("cannot read or change anything", async () => {
    const a = await scan(me, examId, "20");
    for (const f of [
      () => S.getExam(other, examId), () => S.getAttempt(other, a.id), () => S.getRegister(other, examId), () => S.getClass(other, classId),
      () => S.pageBytes(other, a.pages[0].id), () => S.deleteExam(other, examId, "Algebra"), () => S.clearAttempt(other, a.id),
      () => S.openAttempt(other, { exam_id: examId, roll: "1", as: "scan" as const, replace_absent: false }),
      () => S.saveDecision(other, a.id, "Q1", { revision: a.revision, decision: sampleDecisions().Q1, note: "", evidence: [] }),
      () => S.approveAttempt(other, a.id, { revision: a.revision, identity_confirmed: true as const }),
    ]) await expect(f()).rejects.toEqual(bad("not_found"));
    expect(await S.listExams(other)).toEqual([]);
  });
  it("is stopped by the database even without a WHERE clause", async () => {
    for (const t of ["classes", "students", "exams", "exam_versions", "attempts", "pages", "page_blobs", "decisions", "approvals", "audit_events"])
      expect(await asUser(other, (q) => q(`select 1 from checker.${t}`)), t).toHaveLength(0);
    const [w] = await asUser(me, (q) => q<{ id: string }>("select id from checker.workspaces"));
    await expect(asUser(other, (q) => q("insert into checker.classes (workspace_id, name) values ($1,'x')", [w.id]))).rejects.toThrow(/row-level security/);
    await expect(asUser(other, (q) => q("select email from checker.users"))).rejects.toThrow(/permission denied/);
    await expect(asUser(other, (q) => q("insert into checker.memberships (workspace_id, user_id) values ($1,$2)", [w.id, other.id]))).rejects.toThrow(/permission denied/);
  });
  it("deleting an account removes its data and nobody else's", async () => {
    const t = await teacher();
    const c = await S.createClass(t, { name: "Temp", section: "", subject: "" });
    await scan(t, await mkExam(t, c.id), "1");
    const count = async () => (await asSystem((q) => q<{ n: number }>("select count(*)::int as n from checker.page_blobs")))[0].n;
    const before = await count();
    await S.deleteAccount(t.id);
    expect(await count()).toBe(before - 1);
    expect((await S.listClasses(me)).length).toBe(1);
  });
});

describe("exports", () => {
  it("escape formulas, keep Hindi, label interim files", async () => {
    const r = await S.getRegister(me, examId);
    const csv = toCsv(table(r));
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain("आरव शर्मा");
    expect(csv.trim().split("\r\n")).toHaveLength(1 + r.counts.approved);
    expect(fileName(r, "csv")).toMatch(/INTERIM-\d+-open/);
    const xml = strFromU8(unzipSync(toXlsx(table(r)))["xl/worksheets/sheet1.xml"]);
    expect(xml).toContain('t="inlineStr"><is><t xml:space="preserve">=SUM(A1)');
    expect(xml).not.toContain("<f>");
  });
});

describe("sign-in", () => {
  it("throttles, burns codes, and limits wrong tries", async () => {
    const logs: string[] = [];
    const log = console.log; console.log = (m: string) => void logs.push(m);
    const email = "code@example.test";
    await requestCode(email, "1.1.1.1");
    await expect(requestCode(email, "1.1.1.1")).rejects.toEqual(bad("slow_down"));
    console.log = log;
    const code = logs.join().match(/(\d{6})/)![1];
    const wrong = code === "000000" ? "111111" : "000000";
    expect(await checkCode(email, wrong)).toBe("code_wrong");
    expect(await checkCode(email, code)).toBe("ok");
    expect(await checkCode(email, code)).toBe("code_expired");
    await asSystem((q) => q("update checker.login_codes set consumed_at = null, attempts = 5 where email=$1", [email]));
    expect(await checkCode(email, code)).toBe("code_expired");
  });
  it("keeps return paths on this site", () => {
    expect(safePath("/app/exams?x=1")).toBe("/app/exams?x=1");
    for (const p of ["//evil.test", "/\\evil.test", "https://evil.test", "javascript:alert(1)", null]) expect(safePath(p)).toBe("/app");
  });
});
