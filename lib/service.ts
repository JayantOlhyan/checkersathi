import { createHash } from "node:crypto";
import { z } from "zod";
import { asSystem, asUser, type Q } from "./db";
import { AppError, notFound, stale } from "./errors";
import { jpegSize } from "./jpeg";
import { changedQuestions, checkScheme, schemeSchema, type Scheme } from "./scheme";
import { decisionSchema, emptyDecision, score, ScoringError, validateDecision, type Decision, type Score } from "./scoring";
import { normRoll } from "./util";

export const LIMITS = { pageBytes: 4_000_000, pagesPerPaper: 24, roster: 500, side: 6000 };

const uuid = z.uuid();
const J = JSON.stringify;

async function workspaceOf(q: Q, userId: string) {
  const [m] = await q<{ workspace_id: string; role: string }>(
    "select workspace_id, role from checker.memberships where user_id = $1 order by created_at limit 1", [userId]);
  if (!m) throw new AppError(403, "no_workspace");
  return m.workspace_id;
}
const audit = (q: Q, ws: string, actor: string, action: string, entity: string, id: string, detail: unknown = {}) =>
  q("insert into checker.audit_events (workspace_id, actor, action, entity, entity_id, detail) values ($1,$2,$3,$4,$5,$6)",
    [ws, actor, action, entity, id, J(detail)]);

/* ---------- classes ---------- */
export const classInput = z.strictObject({
  name: z.string().trim().min(1).max(40),
  section: z.string().trim().max(20).default(""),
  subject: z.string().trim().max(60).default(""),
});
export type ClassRow = { id: string; name: string; section: string; subject: string; students: number };

export const listClasses = (user: string) => asUser(user, (q) => q<ClassRow>(
  `select c.id, c.name, c.section, c.subject, count(s.id) filter (where s.active)::int as students
     from checker.classes c left join checker.students s on s.class_id = c.id
    group by c.id order by c.created_at`));

export const createClass = (user: string, input: z.infer<typeof classInput>) => asUser(user, async (q) => {
  const ws = await workspaceOf(q, user);
  const [c] = await q<{ id: string }>(
    "insert into checker.classes (workspace_id, name, section, subject) values ($1,$2,$3,$4) returning id",
    [ws, input.name, input.section, input.subject]);
  await audit(q, ws, user, "class.create", "class", c.id);
  return c;
});

export type Student = { id: string; roll: string; name: string };
export const getClass = (user: string, id: string) => asUser(user, async (q) => {
  const [c] = await q<ClassRow>("select id, name, section, subject from checker.classes where id = $1", [uuid.parse(id)]);
  if (!c) throw notFound();
  const students = await q<Student>(
    "select id, roll, name from checker.students where class_id = $1 and active order by length(roll), roll", [id]);
  return { ...c, students };
});

export const rosterInput = z.strictObject({
  students: z.array(z.strictObject({ roll: z.string().trim().min(1).max(30), name: z.string().trim().max(80) })).min(1).max(LIMITS.roster),
});
/** Adds new rolls and updates names. Never removes a pupil who is missing from the list. */
export const importRoster = (user: string, classId: string, input: z.infer<typeof rosterInput>) => asUser(user, async (q) => {
  const ws = await workspaceOf(q, user);
  const [c] = await q("select id from checker.classes where id = $1 for update", [uuid.parse(classId)]);
  if (!c) throw notFound();
  const rows = input.students.map((s) => ({ roll: normRoll(s.roll), name: s.name.normalize("NFC") }));
  const dup = rows.map((r) => r.roll).filter((r, i, a) => a.indexOf(r) !== i);
  if (dup.length) throw new AppError(422, "duplicate_rolls", { rolls: [...new Set(dup)] });
  await q(
    `insert into checker.students (workspace_id, class_id, roll, name)
     select $1, $2, r.roll, r.name from jsonb_to_recordset($3::jsonb) as r(roll text, name text)
     on conflict (class_id, roll) where active do update set name = excluded.name`, [ws, classId, J(rows)]);
  await audit(q, ws, user, "roster.import", "class", classId, { count: rows.length });
  return { count: rows.length };
});
export const removeStudent = (user: string, classId: string, studentId: string) => asUser(user, async (q) => {
  const [s] = await q("update checker.students set active = false where id = $1 and class_id = $2 returning id",
    [uuid.parse(studentId), uuid.parse(classId)]);
  if (!s) throw notFound();
  await audit(q, await workspaceOf(q, user), user, "roster.remove", "student", studentId);
  return {};
});

/* ---------- exams ---------- */
export const examInput = z.strictObject({
  class_id: uuid,
  title: z.string().trim().min(1).max(120),
  subject: z.string().trim().max(60).default(""),
  set_label: z.string().trim().min(1).max(10).default("A"),
  medium: z.enum(["en", "hi", "mixed"]).default("en"),
  exam_date: z.iso.date().nullable().default(null),
  scheme: schemeSchema,
});
export type Exam = {
  id: string; class_id: string; class_name: string; title: string; subject: string; set_label: string; medium: string;
  exam_date: string | null; scheme: Scheme; revision: number; published_version: number | null; archived_at: Date | null;
};
export type Status = "unscanned" | "draft" | "review" | "rescan" | "approved" | "absent" | "exempt";
export type Counts = Record<Status | "total", number>;
const EXAM_COLS = `e.id, e.class_id, trim(c.name || ' ' || c.section) as class_name, e.title, e.subject, e.set_label, e.medium,
  e.exam_date, e.scheme, e.revision, e.published_version, e.archived_at`;

const examRow = async (q: Q, id: string, lock = false) => {
  const [e] = await q<Exam>(
    `select ${EXAM_COLS} from checker.exams e join checker.classes c on c.id = e.class_id where e.id = $1 ${lock ? "for update of e" : ""}`,
    [uuid.parse(id)]);
  if (!e) throw notFound();
  return e;
};

/** Every pupil is in exactly one state, so the parts always add up to the total. */
const COUNT_SQL = `
  select e.id as exam_id, s.status, count(*)::int as n from checker.exams e
  cross join lateral (
    select a.status from checker.attempts a where a.exam_id = e.id
    union all
    select 'unscanned' from checker.students st where st.class_id = e.class_id and st.active
      and not exists (select 1 from checker.attempts a where a.exam_id = e.id and a.roll = st.roll)
  ) s`;
const toCounts = (rows: { status: Status; n: number }[]): Counts => {
  const c: Counts = { unscanned: 0, draft: 0, review: 0, rescan: 0, approved: 0, absent: 0, exempt: 0, total: 0 };
  for (const r of rows) { c[r.status] += r.n; c.total += r.n; }
  return c;
};

export type ExamSummary = Omit<Exam, "scheme"> & { counts: Counts };
export const listExams = (user: string, o: { archived?: boolean } = {}) => asUser(user, async (q) => {
  const exams = await q<Omit<Exam, "scheme">>(
    `select ${EXAM_COLS.replace("e.scheme,", "")} from checker.exams e join checker.classes c on c.id = e.class_id
      where (e.archived_at is not null) = $1 order by e.updated_at desc`, [!!o.archived]);
  const counts = await q<{ exam_id: string; status: Status; n: number }>(`${COUNT_SQL} group by 1, 2`);
  return exams.map((e): ExamSummary => ({ ...e, counts: toCounts(counts.filter((c) => c.exam_id === e.id)) }));
});

export const getExam = (user: string, id: string) => asUser(user, async (q) => {
  const e = await examRow(q, id);
  const counts = await q<{ status: Status; n: number }>(`${COUNT_SQL} where e.id = $1 group by e.id, s.status`, [id]);
  const [v] = e.published_version
    ? await q<{ scheme: Scheme }>("select scheme from checker.exam_versions where exam_id = $1 and version = $2", [id, e.published_version])
    : [];
  return { ...e, counts: toCounts(counts), published: v?.scheme ?? null };
});

export const createExam = (user: string, input: z.infer<typeof examInput>) => asUser(user, async (q) => {
  const ws = await workspaceOf(q, user);
  const [c] = await q("select id from checker.classes where id = $1", [input.class_id]);
  if (!c) throw notFound();
  const [e] = await q<{ id: string; revision: number }>(
    `insert into checker.exams (workspace_id, class_id, title, subject, set_label, medium, exam_date, scheme)
     values ($1,$2,$3,$4,$5,$6,$7,$8) returning id, revision`,
    [ws, input.class_id, input.title, input.subject, input.set_label, input.medium, input.exam_date, J(input.scheme)]);
  await audit(q, ws, user, "exam.create", "exam", e.id);
  return e;
});

export const examPatch = examInput.omit({ class_id: true }).extend({ revision: z.number().int() });
export const updateExam = (user: string, id: string, p: z.infer<typeof examPatch>) => asUser(user, async (q) => {
  const e = await examRow(q, id, true);
  if (e.revision !== p.revision) throw stale(e.revision);
  await q(`update checker.exams set title=$2, subject=$3, set_label=$4, medium=$5, exam_date=$6, scheme=$7,
             revision = revision + 1, updated_at = now() where id = $1`,
    [id, p.title, p.subject, p.set_label, p.medium, p.exam_date, J(p.scheme)]);
  return { revision: e.revision + 1 };
});

export const publishInput = z.strictObject({ revision: z.number().int(), confirm: z.boolean().default(false) });
/**
 * Freezes the draft as a new version. If papers already exist, the caller gets
 * the list of affected questions first and must confirm. Unchanged decisions
 * are kept; changed ones go back to undecided; affected approvals are superseded.
 */
export const publishExam = (user: string, id: string, input: z.infer<typeof publishInput>) => asUser(user, async (q) => {
  const ws = await workspaceOf(q, user);
  const e = await examRow(q, id, true);
  if (e.revision !== input.revision) throw stale(e.revision);
  const issues = checkScheme(e.scheme);
  if (issues.length) throw new AppError(422, "scheme_invalid", { issues });

  const next = (e.published_version ?? 0) + 1;
  let affected: { id: string; status: Status; revision: number }[] = [];
  let reset: string[] = [];
  if (e.published_version) {
    const [old] = await q<{ scheme: Scheme }>(
      "select scheme from checker.exam_versions where exam_id = $1 and version = $2", [id, e.published_version]);
    const d = changedQuestions(old.scheme, e.scheme);
    if (!d.changed.length && !d.added.length && !d.removed.length && !d.rules) return { version: e.published_version };
    affected = await q("select id, status, revision from checker.attempts where exam_id = $1 for update", [id]);
    reset = [...d.changed, ...d.removed];
    const marked = affected.filter((a) => !["absent", "exempt"].includes(a.status)).length;
    if (marked && !input.confirm)
      throw new AppError(409, "affects_papers", {
        papers: marked, approved: affected.filter((a) => a.status === "approved").length,
        questions: [...d.changed.map((k) => e.scheme.questions.find((x) => x.id === k)!.label),
          ...d.added.map((k) => e.scheme.questions.find((x) => x.id === k)!.label),
          ...d.removed.map((k) => old.scheme.questions.find((x) => x.id === k)!.label)],
      });
  }
  await q("insert into checker.exam_versions (workspace_id, exam_id, version, scheme, published_by) values ($1,$2,$3,$4,$5)",
    [ws, id, next, J(e.scheme), user]);
  await q("update checker.exams set published_version = $2, updated_at = now() where id = $1", [id, next]);
  for (const a of affected) {
    const dropped = await q("delete from checker.decisions where attempt_id = $1 and question_id = any($2) returning question_id, decision", [a.id, reset]);
    if (a.status === "approved")
      await q("update checker.approvals set superseded_at = now(), superseded_reason = $2 where attempt_id = $1 and superseded_at is null",
        [a.id, `scheme version ${next}`]);
    await q("update checker.attempts set version = $2, revision = revision + 1, status = case when status = 'approved' then 'review' else status end, updated_at = now() where id = $1",
      [a.id, next]);
    await audit(q, ws, user, "attempt.rescheme", "attempt", a.id, { version: next, dropped });
  }
  await audit(q, ws, user, "exam.publish", "exam", id, { version: next });
  return { version: next };
});

export const archiveExam = (user: string, id: string, archived: boolean) => asUser(user, async (q) => {
  await examRow(q, id, true);
  await q("update checker.exams set archived_at = case when $2 then now() end where id = $1", [id, archived]);
  await audit(q, await workspaceOf(q, user), user, archived ? "exam.archive" : "exam.restore", "exam", id);
  return {};
});
/** Copies the structure only. No papers, no marks. */
export const duplicateExam = (user: string, id: string) => asUser(user, async (q) => {
  const ws = await workspaceOf(q, user);
  await examRow(q, id);
  const [n] = await q<{ id: string }>(
    `insert into checker.exams (workspace_id, class_id, title, subject, set_label, medium, scheme)
     select workspace_id, class_id, left(title, 110) || ' (copy)', subject, set_label, medium, scheme from checker.exams where id = $1 returning id`, [id]);
  await audit(q, ws, user, "exam.duplicate", "exam", n.id, { from: id });
  return n;
});
export const deleteExam = (user: string, id: string, title: string) => asUser(user, async (q) => {
  const e = await examRow(q, id, true);
  if (title.trim() !== e.title) throw new AppError(422, "title_mismatch");
  await q("delete from checker.exams where id = $1", [id]);
  await audit(q, await workspaceOf(q, user), user, "exam.delete", "exam", id);
  return {};
});

/* ---------- papers ---------- */
export type Attempt = {
  id: string; exam_id: string; roll: string; name: string | null; version: number; status: Status;
  rescan_note: string; feedback: string; revision: number;
};
const ATT = `a.id, a.exam_id, a.roll, s.name, a.version, a.status, a.rescan_note, a.feedback, a.revision
  from checker.attempts a left join checker.students s on s.id = a.student_id`;
const attemptRow = async (q: Q, id: string, lock = false) => {
  const [a] = await q<Attempt>(`select ${ATT} where a.id = $1 ${lock ? "for update of a" : ""}`, [uuid.parse(id)]);
  if (!a) throw notFound();
  return a;
};

export const attemptInput = z.strictObject({
  exam_id: uuid,
  roll: z.string().trim().min(1).max(30),
  as: z.enum(["scan", "absent", "exempt"]).default("scan"),
  replace_absent: z.boolean().default(false),
});
/** One paper per roll per exam. A second request for the same roll returns the paper that exists. */
export const openAttempt = (user: string, input: z.infer<typeof attemptInput>) => asUser(user, async (q) => {
  const ws = await workspaceOf(q, user);
  const e = await examRow(q, input.exam_id);
  if (!e.published_version) throw new AppError(409, "exam_not_ready");
  const roll = normRoll(input.roll);
  const status = input.as === "scan" ? "draft" : input.as;
  // The one thing a plan pays for: starting a new paper. Everything already scanned stays open to mark, export and delete.
  const paid = async () => { if (input.as === "scan" && !(await q<{ ok: boolean }>("select checker.has_access() as ok"))[0].ok) throw new AppError(402, "plan_needed"); };
  const [made] = await q<{ id: string }>(
    `insert into checker.attempts (workspace_id, exam_id, student_id, roll, version, status)
     values ($1,$2,(select id from checker.students where class_id = $3 and roll = $4 and active),$4,$5,$6)
     on conflict (exam_id, roll) do nothing returning id`, [ws, e.id, e.class_id, roll, e.published_version, status]);
  if (made) {
    await paid();
    await audit(q, ws, user, `attempt.${input.as}`, "attempt", made.id);
    return { id: made.id, roll, status, revision: 1, existing: false };
  }
  const [a] = await q<Attempt>(`select ${ATT} where a.exam_id = $1 and a.roll = $2 for update of a`, [e.id, roll]);
  const empty = ["absent", "exempt", "draft"].includes(a.status);
  if (a.status !== status && empty) {
    if (input.as === "scan" && !input.replace_absent) throw new AppError(409, "marked_absent", { status: a.status });
    await paid();
    if (input.as !== "scan") {
      const [p] = await q("select 1 from checker.pages where attempt_id = $1 and removed_at is null limit 1", [a.id]);
      if (p) throw new AppError(409, "has_pages");
    }
    await q("update checker.attempts set status = $2, version = $3, revision = revision + 1, updated_at = now() where id = $1", [a.id, status, e.published_version]);
    await audit(q, ws, user, `attempt.${input.as}`, "attempt", a.id, { from: a.status });
    return { id: a.id, roll, status, revision: a.revision + 1, existing: false };
  }
  if (input.as !== "scan" && a.status !== status) throw new AppError(409, "has_pages");
  return { id: a.id, roll, status: a.status, revision: a.revision, existing: true };
});
/** Undo for absent/exempt and for a scan that was opened and never got a page. */
export const clearAttempt = (user: string, id: string) => asUser(user, async (q) => {
  const a = await attemptRow(q, id, true);
  await q("delete from checker.attempts where id = $1", [id]);
  await audit(q, await workspaceOf(q, user), user, "attempt.delete", "attempt", id, { roll: a.roll, status: a.status });
  return {};
});

export type Page = { id: string; position: number; sha256: string; width: number; height: number; rotation: number; crop: Crop | null; warnings: string[] };
const cropSchema = z.strictObject({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().min(0.05).max(1), h: z.number().min(0.05).max(1) })
  .refine((c) => c.x + c.w <= 1.0001 && c.y + c.h <= 1.0001);
export type Crop = z.infer<typeof cropSchema>;

/** Stores one page. Safe to retry: the page id comes from the client and the bytes are hash-checked. */
export const putPage = (user: string, attemptId: string, pageId: string, bytes: Uint8Array, sha: string) => {
  uuid.parse(attemptId); uuid.parse(pageId);
  if (bytes.length > LIMITS.pageBytes) throw new AppError(413, "page_too_large");
  const size = jpegSize(bytes);
  if (!size || Math.max(size.width, size.height) > LIMITS.side) throw new AppError(422, "not_an_image");
  const actual = createHash("sha256").update(bytes).digest("hex");
  if (actual !== sha) throw new AppError(422, "hash_mismatch");
  return asUser(user, async (q) => {
    const a = await attemptRow(q, attemptId, true);
    if (!["draft", "review", "rescan"].includes(a.status)) throw new AppError(409, "locked");
    const [had] = await q<{ attempt_id: string; sha256: string }>("select attempt_id, sha256 from checker.pages where id = $1", [pageId]);
    if (had) {
      if (had.attempt_id !== attemptId || had.sha256 !== sha) throw new AppError(409, "page_conflict");
      return { id: pageId, verified: true };
    }
    const [{ n }] = await q<{ n: number }>("select count(*)::int as n from checker.pages where attempt_id = $1", [attemptId]);
    if (n >= LIMITS.pagesPerPaper * 2) throw new AppError(422, "too_many_pages");
    const ws = await workspaceOf(q, user);
    // Uploaded pages stay out of the paper (removed_at set) until the manifest names them.
    await q(`insert into checker.pages (id, workspace_id, attempt_id, position, sha256, width, height, removed_at)
             values ($1,$2,$3,$4,$5,$6,$7, now())`, [pageId, ws, attemptId, 1000 + n, sha, size.width, size.height]);
    await q("insert into checker.page_blobs (page_id, workspace_id, bytes) values ($1,$2,$3)", [pageId, ws, Buffer.from(bytes)]);
    return { id: pageId, verified: true };
  });
};

export const manifestInput = z.strictObject({
  revision: z.number().int(),
  pages: z.array(z.strictObject({
    id: uuid, rotation: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
    crop: cropSchema.nullable().default(null),
    warnings: z.array(z.enum(["blurry", "dark", "small", "duplicate"])).max(4).default([]),
  })).min(1).max(LIMITS.pagesPerPaper),
});
/** Commits the page order. If the set of pages changed, earlier confirmations must be given again. */
export const commitPages = (user: string, attemptId: string, m: z.infer<typeof manifestInput>) => asUser(user, async (q) => {
  const a = await attemptRow(q, attemptId, true);
  if (!["draft", "review", "rescan"].includes(a.status)) throw new AppError(409, "locked");
  const all = await q<Page & { removed_at: Date | null }>("select * from checker.pages where attempt_id = $1", [attemptId]);
  const ids = m.pages.map((p) => p.id);
  if (new Set(ids).size !== ids.length || ids.some((i) => !all.some((p) => p.id === i))) throw new AppError(422, "missing_pages");
  const live = all.filter((p) => !p.removed_at).sort((x, y) => x.position - y.position);
  const same = J(live.map((p) => [p.id, p.rotation, p.crop])) === J(m.pages.map((p) => [p.id, p.rotation, p.crop]));
  if (same && a.status === "review") return { revision: a.revision, pages: ids.length };
  if (a.revision !== m.revision) throw stale(a.revision);
  await q("update checker.pages set removed_at = now() where attempt_id = $1 and removed_at is null and not (id = any($2::uuid[]))", [attemptId, ids]);
  for (const [i, p] of m.pages.entries())
    await q("update checker.pages set position=$2, rotation=$3, crop=$4, warnings=$5, removed_at=null where id=$1",
      [p.id, i + 1, p.rotation, p.crop && J(p.crop), J(p.warnings)]);
  const changedSet = J(live.map((p) => p.id).sort()) !== J([...ids].sort());
  if (changedSet)
    await q(`update checker.decisions set decision = jsonb_set(decision, '{confirmed}', 'false') where attempt_id = $1`, [attemptId]);
  await q("update checker.attempts set status='review', rescan_note='', revision=revision+1, updated_at=now() where id=$1", [attemptId]);
  await audit(q, await workspaceOf(q, user), user, "pages.commit", "attempt", attemptId, { pages: ids, changedSet });
  return { revision: a.revision + 1, pages: ids.length };
});

export const pageBytes = (user: string, pageId: string) => asUser(user, async (q) => {
  const [r] = await q<{ bytes: Uint8Array }>("select bytes from checker.page_blobs where page_id = $1", [uuid.parse(pageId)]);
  if (!r) throw notFound();
  return r.bytes;
});

/* ---------- marking ---------- */
const evidenceSchema = z.array(z.strictObject({ page: uuid, x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().min(0).max(1), h: z.number().min(0).max(1) })).max(12);
export type Evidence = z.infer<typeof evidenceSchema>;
type DecisionRow = { question_id: string; decision: Decision; note: string; evidence: Evidence };

const loadDecisions = async (q: Q, id: string) =>
  q<DecisionRow>("select question_id, decision, note, evidence from checker.decisions where attempt_id = $1", [id]);
const byQ = (rows: DecisionRow[]) => Object.fromEntries(rows.map((r) => [r.question_id, r.decision]));

export type Approval = { id: string; total_units: number; max_units: number; scale: number; approved_at: Date; snapshot: { result: Score; feedback: string } };
export const getAttempt = (user: string, id: string) => asUser(user, async (q) => {
  const a = await attemptRow(q, id);
  const e = await examRow(q, a.exam_id);
  const [v] = await q<{ scheme: Scheme }>("select scheme from checker.exam_versions where exam_id=$1 and version=$2", [a.exam_id, a.version]);
  const pages = await q<Page>("select id, position, sha256, width, height, rotation, crop, warnings from checker.pages where attempt_id=$1 and removed_at is null order by position", [id]);
  const rows = await loadDecisions(q, id);
  const [approval] = await q<Approval>("select id, total_units, max_units, scale, approved_at, snapshot from checker.approvals where attempt_id=$1 and superseded_at is null", [id]);
  const queue = await q<{ id: string; roll: string }>("select id, roll from checker.attempts where exam_id=$1 and status='review' order by length(roll), roll", [a.exam_id]);
  return {
    ...a, exam: { id: e.id, title: e.title, class_name: e.class_name, set_label: e.set_label, published_version: e.published_version },
    scheme: v.scheme, pages, approval: approval ?? null, queue,
    decisions: byQ(rows), notes: Object.fromEntries(rows.map((r) => [r.question_id, r.note])),
    evidence: Object.fromEntries(rows.map((r) => [r.question_id, r.evidence])),
  };
});
export type AttemptView = Awaited<ReturnType<typeof getAttempt>>;

export const decisionInput = z.strictObject({
  revision: z.number().int(), decision: decisionSchema,
  note: z.string().trim().max(1000).default(""), evidence: evidenceSchema.default([]),
});
export const saveDecision = (user: string, attemptId: string, qid: string, input: z.infer<typeof decisionInput>) => asUser(user, async (q) => {
  const a = await attemptRow(q, attemptId, true);
  if (a.status !== "review") throw new AppError(409, "locked");
  if (a.revision !== input.revision) throw stale(a.revision);
  const [v] = await q<{ scheme: Scheme }>("select scheme from checker.exam_versions where exam_id=$1 and version=$2", [a.exam_id, a.version]);
  const question = v.scheme.questions.find((x) => x.id === qid);
  if (!question) throw notFound();
  try { validateDecision(question, input.decision); }
  catch (err) { if (err instanceof ScoringError) throw new AppError(422, "invalid_marks", { reason: err.message }); throw err; }
  if (input.evidence.length) {
    const own = await q<{ id: string }>("select id from checker.pages where attempt_id=$1 and removed_at is null", [attemptId]);
    if (input.evidence.some((r) => !own.some((p) => p.id === r.page))) throw new AppError(422, "wrong_page");
  }
  const [before] = await q<DecisionRow>("select decision, note from checker.decisions where attempt_id=$1 and question_id=$2", [attemptId, qid]);
  const ws = await workspaceOf(q, user);
  await q(`insert into checker.decisions (workspace_id, attempt_id, question_id, decision, note, evidence, updated_by)
           values ($1,$2,$3,$4,$5,$6,$7) on conflict (attempt_id, question_id)
           do update set decision=excluded.decision, note=excluded.note, evidence=excluded.evidence, updated_by=excluded.updated_by, updated_at=now()`,
    [ws, attemptId, qid, J(input.decision), input.note, J(input.evidence), user]);
  await q("update checker.attempts set revision=revision+1, updated_at=now() where id=$1", [attemptId]);
  if (J(before?.decision) !== J(input.decision))
    await audit(q, ws, user, "decision.save", "attempt", attemptId, { question: qid, before: before?.decision ?? null, after: input.decision });
  return { revision: a.revision + 1 };
});

export const attemptPatch = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("feedback"), revision: z.number().int(), feedback: z.string().trim().max(2000) }),
  z.strictObject({ action: z.literal("rescan"), revision: z.number().int(), note: z.string().trim().max(200) }),
]);
export const patchAttempt = (user: string, id: string, p: z.infer<typeof attemptPatch>) => asUser(user, async (q) => {
  const a = await attemptRow(q, id, true);
  if (a.status !== "review") throw new AppError(409, "locked");
  if (a.revision !== p.revision) throw stale(a.revision);
  if (p.action === "feedback") await q("update checker.attempts set feedback=$2, revision=revision+1 where id=$1", [id, p.feedback]);
  else {
    await q("update checker.attempts set status='rescan', rescan_note=$2, revision=revision+1, updated_at=now() where id=$1", [id, p.note]);
    await audit(q, await workspaceOf(q, user), user, "attempt.rescan", "attempt", id, { note: p.note });
  }
  return { revision: a.revision + 1 };
});

export const approveInput = z.strictObject({ revision: z.number().int(), identity_confirmed: z.literal(true) });
export const approveAttempt = (user: string, id: string, input: z.infer<typeof approveInput>) => asUser(user, async (q) => {
  const a = await attemptRow(q, id, true);
  if (a.status === "approved") {
    const [had] = await q<{ total_units: number }>("select total_units from checker.approvals where attempt_id=$1 and superseded_at is null", [id]);
    return { total: had.total_units, revision: a.revision, already: true };
  }
  if (a.status !== "review") throw new AppError(409, "locked");
  if (a.revision !== input.revision) throw stale(a.revision);
  const e = await examRow(q, a.exam_id);
  if (e.published_version !== a.version) throw new AppError(409, "old_version");
  const [v] = await q<{ scheme: Scheme }>("select scheme from checker.exam_versions where exam_id=$1 and version=$2", [a.exam_id, a.version]);
  const pages = await q<{ id: string; sha256: string }>("select id, sha256 from checker.pages where attempt_id=$1 and removed_at is null order by position", [id]);
  if (!pages.length) throw new AppError(422, "missing_pages");
  const rows = await loadDecisions(q, id);
  const result = score(v.scheme, byQ(rows));
  if (result.total === null) throw new AppError(422, "unresolved", { questions: result.unresolved });
  const ws = await workspaceOf(q, user);
  await q(`insert into checker.approvals (workspace_id, attempt_id, attempt_revision, version, total_units, max_units, scale, snapshot, approved_by)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [ws, id, a.revision, a.version, result.total, result.max, v.scheme.scale, J({ result, decisions: rows, pages, feedback: a.feedback }), user]);
  await q("update checker.attempts set status='approved', revision=revision+1, updated_at=now() where id=$1", [id]);
  await audit(q, ws, user, "attempt.approve", "attempt", id, { total: result.total });
  return { total: result.total, revision: a.revision + 1, already: false };
});

export const reopenInput = z.strictObject({ reason: z.string().trim().min(3).max(300) });
export const reopenAttempt = (user: string, id: string, input: z.infer<typeof reopenInput>) => asUser(user, async (q) => {
  const a = await attemptRow(q, id, true);
  if (a.status !== "approved") throw new AppError(409, "locked");
  await q("update checker.approvals set superseded_at=now(), superseded_reason=$2 where attempt_id=$1 and superseded_at is null", [id, input.reason]);
  await q("update checker.attempts set status='review', revision=revision+1, updated_at=now() where id=$1", [id]);
  await audit(q, await workspaceOf(q, user), user, "attempt.reopen", "attempt", id, { reason: input.reason });
  return { revision: a.revision + 1 };
});

/* ---------- lists, register, account ---------- */
export type RegisterRow = {
  id: string | null; roll: string; name: string; status: Status; rescan_note: string;
  total: number | null; questions: Score["questions"]; feedback: string; approved_by: string | null; revision: number;
};
export const getRegister = (user: string, examId: string) => asUser(user, async (q) => {
  const e = await examRow(q, examId);
  const rows = await q<Omit<RegisterRow, "questions" | "feedback" | "approved_by"> & { snapshot: Approval["snapshot"] | null }>(
    `select a.id, a.roll, coalesce(s.name,'') as name, a.status, a.rescan_note, a.revision, p.total_units as total, p.snapshot
       from checker.attempts a left join checker.students s on s.id = a.student_id
       left join checker.approvals p on p.attempt_id = a.id and p.superseded_at is null
      where a.exam_id = $1
     union all
     select null, st.roll, st.name, 'unscanned', '', 0, null, null from checker.students st
      where st.class_id = $2 and st.active and not exists (select 1 from checker.attempts a where a.exam_id = $1 and a.roll = st.roll)`,
    [examId, e.class_id]);
  rows.sort((a, b) => a.roll.localeCompare(b.roll, "en", { numeric: true }));
  const [v] = e.published_version
    ? await q<{ scheme: Scheme }>("select scheme from checker.exam_versions where exam_id=$1 and version=$2", [examId, e.published_version]) : [];
  const out = rows.map(({ snapshot, ...r }): RegisterRow => ({ ...r, questions: snapshot?.result.questions ?? [], feedback: snapshot?.feedback ?? "", approved_by: null }));
  const approved = out.filter((r) => r.status === "approved");
  for (const r of approved) if (r.total === null) throw new AppError(500, "register_mismatch");
  return {
    exam: { id: e.id, title: e.title, class_name: e.class_name, subject: e.subject, set_label: e.set_label, exam_date: e.exam_date },
    scheme: v?.scheme ?? e.scheme, rows: out,
    counts: toCounts(out.map((r) => ({ status: r.status, n: 1 }))),
    /** Approved papers only. Absent, exempt and pending are never averaged in as zero. */
    average: approved.length ? approved.reduce((n, r) => n + r.total!, 0) / approved.length : null,
  };
});
export type Register = Awaited<ReturnType<typeof getRegister>>;

export const reviewQueue = (user: string) => asUser(user, (q) => q<Attempt & { title: string; class_name: string; pages: number; done: number; questions: number }>(
  `select a.id, a.exam_id, a.roll, s.name, a.status, a.rescan_note, a.revision, e.title, trim(c.name || ' ' || c.section) as class_name,
     (select count(*)::int from checker.pages p where p.attempt_id = a.id and p.removed_at is null) as pages,
     (select count(*)::int from checker.decisions d where d.attempt_id = a.id and (d.decision->>'confirmed')::boolean) as done,
     (select jsonb_array_length(v.scheme->'questions') from checker.exam_versions v where v.exam_id = a.exam_id and v.version = a.version) as questions
   from checker.attempts a join checker.exams e on e.id = a.exam_id join checker.classes c on c.id = e.class_id
   left join checker.students s on s.id = a.student_id
   where a.status in ('draft','review','rescan') and e.archived_at is null order by e.updated_at desc, length(a.roll), a.roll`));

export const exportAccount = (user: string) => asUser(user, async (q) => {
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), note: "Page images are listed by hash. Download them from each paper." };
  for (const t of ["classes", "students", "exams", "exam_versions", "attempts", "pages", "decisions", "approvals", "audit_events"])
    out[t] = await q(`select * from checker.${t}`);
  out.subscriptions = await q("select id, plan_id, days, paid_paise, starts_at, ends_at, created_at, cancelled_at from checker.subscriptions");
  return out;
});
/** Removes the account and every workspace where this person is the only member. */
export const deleteAccount = (user: string) => asSystem(async (q) => {
  await q(`delete from checker.workspaces w where exists (select 1 from checker.memberships m where m.workspace_id = w.id and m.user_id = $1)
             and not exists (select 1 from checker.memberships m where m.workspace_id = w.id and m.user_id <> $1)`, [user]);
  await q("delete from checker.login_codes where email = (select email from checker.users where id = $1)", [user]);
  await q("delete from checker.users where id = $1", [user]);
});
export { emptyDecision };
