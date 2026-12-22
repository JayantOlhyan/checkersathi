import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { can, type Access, type Principal } from "@/lib/access";
import * as A from "@/lib/admin";
import { openSession, openSpace, userFor } from "@/lib/auth-core";
import { asSystem, asUser } from "@/lib/db";
import { SAMPLE_SCHEME, sampleDecisions } from "@/lib/sample";
import * as C from "@/lib/school";
import * as S from "@/lib/service";
import { fakeJpeg, teacher } from "./helpers";

process.env.CHECKER_DB = "memory";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "";
process.env.SCHOOLS = "1";
process.env.ADMIN_EMAILS = "operator@example.test";
const bad = (code: string) => expect.objectContaining({ code });
type Who = Principal & { email: string };
const at = (w: Who, ws: string): Who => ({ ...w, ws });

const session = async (w: Who) => openSession(w.email, "test", true);
const join = async (by: Who, w: Who, i: Partial<Parameters<typeof C.invite>[1]>) => {
  const { token } = await C.invite(by, { email: w.email, role: "teacher", department_id: null, class_id: null, ...i });
  await C.acceptInvite(w, await session(w), { token });
  return at(w, by.ws);
};
const mkExam = async (u: Principal, c: string, title = "Algebra") => {
  const e = await S.createExam(u, { class_id: c, title, subject: "", set_label: "A", medium: "en", exam_date: null, scheme: SAMPLE_SCHEME });
  await S.publishExam(u, e.id, { revision: 1, confirm: false });
  return e.id;
};
const scan = async (u: Principal, exam: string, roll: string) => {
  const a = await S.openAttempt(u, { exam_id: exam, roll, as: "scan", replace_absent: false });
  const f = fakeJpeg();
  await S.putPage(u, a.id, f.id, f.bytes, f.sha);
  const r = await S.commitPages(u, a.id, { revision: a.revision, pages: [{ id: f.id, rotation: 0, crop: null, warnings: [] }] });
  return { id: a.id, revision: r.revision, page: f.id };
};
const mark = async (u: Principal, a: { id: string; revision: number }) => {
  let rev = a.revision;
  for (const [k, decision] of Object.entries(sampleDecisions())) rev = (await S.saveDecision(u, a.id, k, { revision: rev, decision, note: "", evidence: [] })).revision;
  return rev;
};
const approve = (u: Principal, id: string, revision: number) => S.approveAttempt(u, id, { revision, identity_confirmed: true });

// School A: maths and science. School B: one class. Shared teaches in both, and heads science while teaching maths.
let solo: Who, principal: Who, admin: Who, hod: Who, t1: Who, t2: Who, shared: Who, principalB: Who, operator: Who;
let A1: string, B1: string, maths: string, science: string, math8: string, sci8: string, b8: string;
let exam1: string, paper1: { id: string; revision: number; page: string };

beforeAll(async () => {
  [solo, principal, admin, hod, t1, t2, shared, principalB, operator] = await Promise.all([undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, "operator@example.test"].map((e) => teacher(e)));
  A1 = (await C.createSchool("School A", principal.email, 20)).id; B1 = (await C.createSchool("School B", principalB.email, 20)).id;
  principal = at(principal, A1); principalB = at(principalB, B1);
  maths = (await C.addDepartment(principal, { name: "Maths" })).id; science = (await C.addDepartment(principal, { name: "Science" })).id;
  math8 = (await S.createClass(principal, { name: "8", section: "A", subject: "Maths" })).id;
  sci8 = (await S.createClass(principal, { name: "8", section: "A", subject: "Science" })).id;
  b8 = (await S.createClass(principalB, { name: "8", section: "B", subject: "Maths" })).id;
  await C.changeDepartment(principal, maths, { action: "link", class_id: math8 }); await C.changeDepartment(principal, science, { action: "link", class_id: sci8 });
  admin = await join(principal, admin, { role: "admin" });
  hod = await join(principal, hod, { role: "hod", department_id: maths });
  t1 = await join(admin, t1, { class_id: math8 }); t2 = await join(admin, t2, { class_id: sci8 });
  shared = await join(principal, shared, { role: "hod", department_id: science });
  await C.changePerson(admin, shared.id, { action: "assign", class_id: math8 }).catch(() => C.changePerson(principal, shared.id, { action: "assign", class_id: math8 }));
  await join(principalB, shared, { class_id: b8 });
  await S.importRoster(t1, math8, { students: [{ roll: "1", name: "Asha" }, { roll: "2", name: "" }] });
  exam1 = await mkExam(t1, math8); paper1 = await scan(t1, exam1, "1");
});

describe("private teachers", () => {
  it("still finish the 9/10 sample and see nothing of any school", async () => {
    const c = await S.createClass(solo, { name: "8", section: "", subject: "" });
    const a = await scan(solo, await mkExam(solo, c.id), "1");
    expect((await approve(solo, a.id, await mark(solo, a))).total).toBe(9);
    await expect(C.schoolHome(solo)).rejects.toEqual(bad("not_found"));
    await expect(S.getExam(solo, exam1)).rejects.toEqual(bad("not_found"));
  });
  it("cannot step into a school by naming it", async () => {
    await expect(S.listClasses(at(solo, A1))).rejects.toEqual(bad("no_workspace"));
    expect(await asUser(at(solo, A1), (q) => q("select 1 from checker.classes"))).toHaveLength(0);
    await expect(openSpace(await session(solo), solo.id, A1)).rejects.toEqual(bad("not_found"));
  });
});

describe("TypeScript and the database agree", () => {
  it("for every person, class and right, reading as the application role", async () => {
    const acts = [["class.see", "see"], ["roster.edit", "roster"], ["paper.read", "read"], ["paper.mark", "work"]] as const;
    let yes = 0;
    for (const w of [principal, admin, hod, t1, t2, shared, at(shared, B1), principalB, solo])
      for (const c of [math8, sci8, b8]) {
        const rows = await asUser(w, async (q) => {
          const [{ a }] = await q<{ a: Access }>("select checker.my_access() as a");
          const [{ mine }] = await q<{ mine: boolean }>("select exists (select 1 from checker.classes where id = $1) as mine", [c]);
          return Promise.all(acts.map(async ([ts, sql]) => ({ ts: can(a, ts, { class_id: c }) && (a.kind === "school"), sql: (await q<{ ok: boolean }>("select checker.class_ok($1, $2, $3) as ok", [w.ws, c, sql]))[0].ok && a.kind === "school", seen: mine, act: ts })));
        });
        for (const r of rows) {
          // A leader's rights cover their whole school, so compare only on classes that belong to it.
          const own = (c === b8) === (w.ws === B1);
          if (own) { expect(r.ts, `${r.act}`).toBe(r.sql); if (r.act === "class.see") expect(r.seen).toBe(r.ts); yes += Number(r.ts); }
          else expect(r.seen).toBe(false);
        }
      }
    expect(yes).toBeGreaterThan(20);
  });
  it("counts what each person can read straight from the tables", async () => {
    const n = async (w: Who, t: string) => (await asUser(w, (q) => q(`select 1 from checker.${t}`))).length;
    for (const t of ["exams", "exam_versions", "attempts", "pages", "page_blobs"]) {
      for (const w of [t1, hod, shared]) expect(await n(w, t), t).toBe(1);
      for (const w of [t2, admin, principal, principalB, at(shared, B1), operator, solo.ws === A1 ? t2 : at(t1, B1)]) expect(await n(w, t), t).toBe(0);
    }
    await expect(asUser(admin, (q) => q("select token_hash from checker.invitations"))).rejects.toThrow(/permission denied/);
    await expect(asUser(admin, (q) => q("select * from checker.spaces_of($1)", [t1.id]))).rejects.toThrow(/permission denied/);
  });
});

describe("classrooms", () => {
  it("another class's teacher, a leader and another school are kept out of every route to a script", async () => {
    for (const w of [t2, admin, principal, principalB, at(shared, B1), operator]) for (const f of [
      () => S.getExam(w, exam1), () => S.getAttempt(w, paper1.id), () => S.pageBytes(w, paper1.page), () => S.getRegister(w, exam1),
      () => S.saveDecision(w, paper1.id, "Q1", { revision: paper1.revision, decision: sampleDecisions().Q1, note: "", evidence: [] }),
      () => approve(w, paper1.id, paper1.revision), () => S.clearAttempt(w, paper1.id), () => S.openAttempt(w, { exam_id: exam1, roll: "2", as: "scan", replace_absent: false }),
    ]) await expect(f()).rejects.toEqual(bad("not_found"));
    expect(await S.listExams(t2)).toEqual([]);
    expect(await S.reviewQueue(principal)).toEqual([]);
  });
  it("a head of department reads their department but does not mark or scan", async () => {
    expect((await S.getAttempt(hod, paper1.id)).can).toMatchObject({ mark: false, approve: false, remove: false });
    expect((await S.getRegister(hod, exam1)).rows).toHaveLength(2);
    await expect(S.saveDecision(hod, paper1.id, "Q1", { revision: paper1.revision, decision: sampleDecisions().Q1, note: "", evidence: [] })).rejects.toEqual(bad("not_allowed"));
    await expect(S.archiveExam(hod, exam1, true)).rejects.toEqual(bad("not_allowed"));
    await expect(asUser(hod, (q) => q("update checker.exams set title = 'x' returning id"))).resolves.toEqual([]);
    await expect(S.createExam(hod, { class_id: math8, title: "x", subject: "", set_label: "A", medium: "en", exam_date: null, scheme: SAMPLE_SCHEME })).rejects.toEqual(bad("not_allowed"));
  });
  it("one person teaches maths and heads science", async () => {
    expect((await S.listExams(shared)).map((e) => [e.id, e.teach])).toEqual([[exam1, true]]);
    const e = await mkExam(t2, sci8, "Plants");
    expect((await S.listExams(shared)).map((x) => [x.title, x.teach]).sort()).toEqual([["Algebra", true], ["Plants", false]]);
    await expect(S.openAttempt(shared, { exam_id: e, roll: "1", as: "scan", replace_absent: false })).rejects.toEqual(bad("not_allowed"));
  });
  it("teachers cannot add classes, and a pupil of another class cannot be put on a paper", async () => {
    await expect(S.createClass(t1, { name: "9", section: "", subject: "" })).rejects.toEqual(bad("not_allowed"));
    await S.importRoster(t2, sci8, { students: [{ roll: "50", name: "Other class" }] });
    const [s] = await asSystem((q) => q<{ id: string }>("select id from checker.students where class_id = $1 and roll = '50'", [sci8]));
    await expect(asSystem((q) => q("update checker.attempts set student_id = $2 where id = $1", [paper1.id, s.id]))).rejects.toThrow(/not in this class/);
  });
});

describe("approval", () => {
  it("follows the principal's rule, and a head never approves their own marking", async () => {
    const e = await mkExam(shared, math8, "Policy"), a = await scan(shared, e, "1");
    await expect(C.updateSchool(admin, { approval: "hod" })).rejects.toEqual(bad("not_allowed"));
    await expect(asUser(admin, (q) => q("update checker.workspaces set approval = 'hod'"))).rejects.toThrow(/only the principal/);
    await C.updateSchool(principal, { approval: "hod" });
    const rev = await mark(shared, a);
    await expect(approve(shared, a.id, rev)).rejects.toEqual(bad("needs_hod"));
    await C.changePerson(principal, shared.id, { action: "give", role: "hod", department_id: maths });
    await expect(approve(shared, a.id, rev)).rejects.toEqual(bad("own_marks"));
    expect((await approve(hod, a.id, rev)).total).toBe(9);
    await expect(S.reopenAttempt(t1, a.id, { reason: "wrong mark" })).rejects.toEqual(bad("needs_hod"));
    expect((await S.reopenAttempt(hod, a.id, { reason: "wrong mark" })).revision).toBeGreaterThan(rev);
    await C.updateSchool(principal, { approval: "teacher" });
    const g = (await C.schoolPeople(principal)).people.find((x) => x.id === shared.id)!.roles.find((r) => r.department === "Maths")!;
    await C.changePerson(principal, shared.id, { action: "take", grant_id: g.id });
  });
});

describe("nobody approves their own marking", () => {
  it("even after a colleague saves every question again", async () => {
    await C.changePerson(principal, shared.id, { action: "give", role: "hod", department_id: maths });
    await C.updateSchool(principal, { approval: "hod" });
    try {
      const a = await scan(shared, await mkExam(shared, math8, "Resaved"), "1");
      const rev = await mark(t1, { id: a.id, revision: await mark(shared, a) });
      expect((await S.getAttempt(shared, a.id)).can.approve).toBe(false);
      await expect(approve(shared, a.id, rev)).rejects.toEqual(bad("own_marks"));
      expect(await asUser(shared, async (q) => (await q<{ ok: boolean }>("select checker.approve_ok($1, $2) as ok", [A1, a.id]))[0].ok)).toBe(false);
      await expect(asUser(shared, (q) => q("delete from checker.markers"))).rejects.toThrow(/permission denied/);
      expect((await approve(hod, a.id, rev)).total).toBe(9);
    } finally {
      await C.updateSchool(principal, { approval: "teacher" });
      const g = (await C.schoolPeople(principal)).people.find((x) => x.id === shared.id)!.roles.find((r) => r.department === "Maths")!;
      await C.changePerson(principal, shared.id, { action: "take", grant_id: g.id });
    }
  });
});

describe("scanning is not marking", () => {
  it("so adding a page to a colleague's marked paper does not count as marking it", async () => {
    const a = await scan(t1, await mkExam(t1, math8, "Pages"), "1"); const rev = await mark(t1, a);
    const f = fakeJpeg(); await S.putPage(shared, a.id, f.id, f.bytes, f.sha);
    await S.commitPages(shared, a.id, { revision: rev, pages: [a.page, f.id].map((id) => ({ id, rotation: 0, crop: null, warnings: [] })) });
    const marked = (w: Who) => asUser(w, async (q) => (await q<{ m: boolean }>("select checker.has_marked($1) as m", [a.id]))[0].m);
    expect([await marked(t1), await marked(shared)]).toEqual([true, false]);
  });
});

describe("records", () => {
  it("empty drafts and absences can be undone, marked papers cannot be erased by a teacher", async () => {
    const e = await mkExam(t1, math8, "Records");
    const d = await S.openAttempt(t1, { exam_id: e, roll: "2", as: "absent", replace_absent: false });
    await S.clearAttempt(t1, d.id);
    const a = await scan(t1, e, "1"), rev = await mark(t1, a);
    for (const f of [() => S.clearAttempt(t1, a.id), () => S.deleteExam(t1, e, "Records")]) await expect(f()).rejects.toEqual(bad("keep_records"));
    const r = await approve(t1, a.id, rev);
    await S.reopenAttempt(t1, a.id, { reason: "check again" }); expect(r.total).toBe(9);
    await expect(S.clearAttempt(t1, a.id)).rejects.toEqual(bad("keep_records"));
    await asUser(t1, (q) => q("delete from checker.exams")); await asUser(t1, (q) => q("delete from checker.attempts"));
    expect((await S.getAttempt(t1, a.id)).id).toBe(a.id);
    // Erasing is the principal's, after 30 days in the archive, with the name and a reason.
    const purge = (w: Who, title = "Records") => C.purgeExam(w, e, { title, reason: "Retention period over" });
    await expect(purge(principal)).rejects.toEqual(bad("too_soon"));
    await S.archiveExam(t1, e, true);
    await asSystem((q) => q("update checker.exams set archived_at = now() - interval '31 days' where id = $1", [e]));
    for (const w of [t1, admin, hod, principalB]) await expect(purge(w)).rejects.toEqual(bad("not_found"));
    await expect(purge(principal, "Other")).rejects.toEqual(bad("title_mismatch"));
    await purge(principal);
    await expect(S.getAttempt(t1, a.id)).rejects.toEqual(bad("not_found"));
    expect((await C.schoolHome(principal)).log.find((l) => l.action === "school.exam_purge")).toMatchObject({ action: "school.exam_purge", detail: { papers: 1 } });
  });
  it("the principal sees counts, never a pupil or a small-group average", async () => {
    const h = await C.schoolHome(principal);
    expect(h.progress.find((x) => x.exam_id === exam1)).toMatchObject({ pupils: 2, waiting: 1, approved: 0, average: null });
    expect(JSON.stringify(h)).not.toContain("Asha");
    expect((await C.schoolHome(admin)).progress).toEqual([]);
    expect(JSON.stringify(await asUser(principal, (q) => q("select * from checker.audit_events")))).not.toContain("decision.save");
  });
});

describe("invitations and people", () => {
  it("work once, for one address, and only while they stand", async () => {
    const n = await teacher(), other = await teacher(), s = await session(n);
    const i = await C.invite(admin, { email: n.email, role: "teacher", department_id: null, class_id: math8 });
    await expect(C.acceptInvite(other, await session(other), { token: i.token })).rejects.toEqual(bad("invite_email"));
    await expect(C.acceptInvite(n, s, { token: `${i.token.slice(0, -4)}AAAA` })).rejects.toEqual(bad("invite_invalid"));
    expect((await C.acceptInvite(n, s, { token: i.token })).name).toBe("School A");
    expect((await userFor(s))!.space).toMatchObject({ id: A1, kind: "school" });
    await expect(C.acceptInvite(n, s, { token: i.token })).rejects.toEqual(bad("invite_invalid"));
    const gone = await C.invite(admin, { email: other.email, role: "teacher", department_id: null, class_id: null });
    await C.revokeInvite(admin, gone.id);
    await expect(C.acceptInvite(other, await session(other), { token: gone.token })).rejects.toEqual(bad("invite_invalid"));
    const late = await C.invite(admin, { email: other.email, role: "teacher", department_id: null, class_id: null });
    await asSystem((q) => q("update checker.invitations set expires_at = now() where id = $1", [late.id]));
    await expect(C.acceptInvite(other, await session(other), { token: late.token })).rejects.toEqual(bad("invite_invalid"));
    expect(JSON.stringify(await asSystem((q) => q("select * from checker.invitations i, checker.audit_events a")))).not.toContain(i.token);
  });
  it("two taps at once join once", async () => {
    const n = await teacher(), s = await session(n), i = await C.invite(admin, { email: n.email, role: "teacher", department_id: null, class_id: null });
    const r = await Promise.allSettled([1, 2].map(() => C.acceptInvite(n, s, { token: i.token })));
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
  });
  it("lapse when the inviter loses the right to give the role", async () => {
    const a2 = await join(principal, await teacher(), { role: "admin" }), n = await teacher();
    const i = await C.invite(a2, { email: n.email, role: "teacher", department_id: null, class_id: null });
    await C.changePerson(principal, a2.id, { action: "suspend" });
    await expect(C.schoolPeople(a2)).rejects.toEqual(bad("no_workspace"));
    await expect(C.acceptInvite(n, await session(n), { token: i.token })).rejects.toEqual(bad("invite_invalid"));
  });
  it("nobody promotes themselves, and an admin cannot reach above their role", async () => {
    await expect(C.invite(admin, { email: "x@example.test", role: "hod", department_id: maths, class_id: null })).rejects.toEqual(bad("not_allowed"));
    await expect(C.invite(t1, { email: "x@example.test", role: "teacher", department_id: null, class_id: null })).rejects.toEqual(bad("not_allowed"));
    for (const w of [admin, principal]) await expect(C.changePerson(w, w.id, { action: "assign", class_id: math8 })).rejects.toEqual(bad("not_allowed"));
    await expect(C.changePerson(admin, admin.id, { action: "give", role: "principal", department_id: null })).rejects.toEqual(bad("not_allowed"));
    for (const x of [principal, hod]) await expect(C.changePerson(admin, x.id, { action: "suspend" })).rejects.toEqual(bad("not_allowed"));
    const raw = (sql: string, v: unknown[], w = admin) => asUser(w, (q) => q(sql, v));
    await expect(raw("insert into checker.role_grants (workspace_id, user_id, role, granted_by) values ($1,$2,'principal',$2)", [A1, admin.id])).rejects.toThrow(/row-level security/);
    await expect(raw("insert into checker.teaching_assignments (workspace_id, user_id, class_id, assigned_by) values ($1,$2,$3,$2)", [A1, admin.id, math8])).rejects.toThrow(/row-level security/);
    await expect(raw("insert into checker.class_departments (workspace_id, class_id, department_id) values ($1,$2,$3)", [A1, sci8, maths], hod)).rejects.toThrow(/row-level security/);
    expect(await raw("update checker.memberships set status = 'suspended' where user_id = $1 returning user_id", [principal.id])).toEqual([]);
  });
  it("suspension and lost classes work on the next request", async () => {
    const n = await join(admin, await teacher(), { class_id: math8 });
    expect(await S.listExams(n)).not.toHaveLength(0);
    await C.changePerson(admin, n.id, { action: "unassign", class_id: math8 });
    expect(await S.listExams(n)).toHaveLength(0);
    await C.changePerson(admin, n.id, { action: "assign", class_id: math8 });
    await C.changePerson(admin, n.id, { action: "suspend" });
    await expect(S.listExams(n)).rejects.toEqual(bad("no_workspace"));
    expect(await asUser(n, (q) => q("select 1 from checker.classes"))).toHaveLength(0);
    await C.changePerson(admin, n.id, { action: "restore" });
    expect(await S.listExams(n)).not.toHaveLength(0);
    await C.changePerson(admin, n.id, { action: "remove" });
    await expect(C.changePerson(admin, n.id, { action: "restore" })).rejects.toEqual(bad("not_found"));
  });
  it("a school keeps a principal until someone else has the role", async () => {
    const p2 = await teacher(), first = await teacher();
    const ws = (await C.createSchool("Handover", first.email, 2)).id, boss = at(first, ws);
    const g = (await C.schoolPeople(boss)).people[0].roles[0];
    for (const f of [() => C.leaveSchool(boss), () => C.changePerson(boss, boss.id, { action: "take", grant_id: g.id }), () => S.deleteAccount(boss.id)]) await expect(f()).rejects.toEqual(bad("last_principal"));
    const next = await join(boss, p2, { role: "principal" });
    const third = await teacher(), i = await C.invite(boss, { email: third.email, role: "teacher", department_id: null, class_id: null });
    await expect(C.acceptInvite(third, await session(third), { token: i.token })).rejects.toEqual(bad("no_seats"));
    const both = await Promise.allSettled([C.leaveSchool(boss), C.leaveSchool(next)]);
    expect(both.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
  });
  it("a paused school closes for everyone at once", async () => {
    await C.setSchool(B1, { suspended: true });
    await expect(S.listClasses(principalB)).rejects.toEqual(bad("no_workspace"));
    await C.setSchool(B1, { suspended: false });
    expect(await S.listClasses(principalB)).toHaveLength(1);
  });
  it("switching the feature off hides schools and leaves private work alone", async () => {
    const s = await session(t1); await openSpace(s, t1.id, A1);
    process.env.SCHOOLS = "";
    const u = (await userFor(s))!;
    process.env.SCHOOLS = "1";
    expect(u.space).toBeNull(); expect(u.spaces.map((x) => x.kind)).toEqual(["private"]);
  });
});

describe("accounts, exports and plans", () => {
  it("a personal export has the private workspace and nothing from the school", async () => {
    const own = at(t1, (await userFor(await session(t1)))!.space!.id);
    await S.createClass(own, { name: "Tuition", section: "", subject: "" });
    const out = JSON.stringify(await S.exportAccount(t1.id));
    expect(out).toContain("Tuition"); expect(out).not.toContain("Asha"); expect(out).not.toContain("Algebra");
  });
  it("deleting an account leaves the school's papers and says who marked them", async () => {
    const n = await join(admin, await teacher(), { class_id: math8 });
    const e = await mkExam(n, math8, "Kept"), a = await scan(n, e, "1");
    await approve(n, a.id, await mark(n, a));
    await S.deleteAccount(n.id);
    expect((await S.getAttempt(t1, a.id)).approval!.total_units).toBe(9);
    const [log] = await asSystem((q) => q<{ actor: string | null; actor_label: string }>("select actor, actor_label from checker.audit_events where entity_id = $1 and action = 'attempt.approve'", [a.id]));
    expect(log).toEqual({ actor: null, actor_label: `${n.email} (account deleted)` });
  });
  it("a plan belongs to the teacher in every school, and shared papers are not billed twice", async () => {
    await A.savePlan(operator, "day", { name_en: "1 day", name_hi: "1 दिन", days: 1, price_paise: 4900, active: true });
    const e2 = await mkExam(at(shared, B1), b8, "B"); const ready = await scan(shared, exam1, "2");
    await A.saveBilling(operator, { charging: true, trial_days: 0, how_to_pay: "UPI" });
    try {
      await expect(S.openAttempt(shared, { exam_id: exam1, roll: "9", as: "scan", replace_absent: false })).rejects.toEqual(bad("plan_needed"));
      await expect(S.openAttempt(at(shared, B1), { exam_id: e2, roll: "9", as: "scan", replace_absent: false })).rejects.toEqual(bad("plan_needed"));
      await approve(shared, ready.id, await mark(shared, ready));
      expect((await S.getRegister(shared, exam1)).rows).toHaveLength(2);
      await A.grant(operator, shared.id, { id: randomUUID(), plan: "day", paid_paise: 0, reference: "" });
      expect((await A.myPlan(shared.id)).state).toBe("paid");
      await S.openAttempt(shared, { exam_id: exam1, roll: "9", as: "scan", replace_absent: false });
      await S.openAttempt(at(shared, B1), { exam_id: e2, roll: "9", as: "scan", replace_absent: false });
      expect((await A.adminClient(operator, shared.id)).client).toMatchObject({ exams: 0, papers: 0, schools: 2 });
    } finally { await A.saveBilling(operator, { charging: false, trial_days: 0, how_to_pay: "UPI" }); }
  });
  it("a principal is not a platform admin, and the platform admin sees no pupils", async () => {
    await expect(A.adminOverview(principal, { q: "", show: "all", page: 1 })).rejects.toEqual(bad("not_found"));
    for (const t of ["classes", "students", "attempts", "decisions"]) expect(await asUser(at(operator, A1), (q) => q(`select 1 from checker.${t}`))).toHaveLength(0);
  });
});
