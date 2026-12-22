import { z } from "zod";

/**
 * A marking scheme. All marks are integers in "units"; `scale` says how many
 * units make one mark (1 = whole marks, 2 = halves, 4 = quarters).
 * Floating point never touches a score.
 */
const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/);

export const criterionSchema = z.strictObject({
  id,
  text: z.string().trim().max(300),
  /** Highest units this row can move the score by. */
  cap: z.number().int().min(1).max(4000),
  kind: z.enum(["earn", "penalty"]),
  /** This row can only earn marks when the named row earned some. */
  needs: id.nullable(),
});

export const questionSchema = z.strictObject({
  id,
  label: z.string().trim().max(12),
  text: z.string().trim().max(2000),
  max: z.number().int().min(1).max(4000),
  group: id.nullable(),
  /** Set for MCQs: the accepted option. The app compares it with the option a teacher confirms. */
  key: z.string().trim().max(20).nullable(),
  answer: z.string().trim().max(2000),
  criteria: z.array(criterionSchema).max(20),
});

export const groupSchema = z.strictObject({
  id,
  label: z.string().trim().max(60),
  choose: z.number().int().min(1).max(20),
  /** What counts when a pupil attempts more than allowed. */
  rule: z.enum(["first", "best", "teacher"]),
});

export const schemeSchema = z.strictObject({
  scale: z.union([z.literal(1), z.literal(2), z.literal(4)]),
  total: z.number().int().min(1).max(4000),
  rounding: z.enum(["none", "half", "whole"]),
  questions: z.array(questionSchema).max(100),
  groups: z.array(groupSchema).max(20),
});

export type Criterion = z.infer<typeof criterionSchema>;
export type Question = z.infer<typeof questionSchema>;
export type Group = z.infer<typeof groupSchema>;
export type Scheme = z.infer<typeof schemeSchema>;

export type SchemeIssue = { code: SchemeIssueCode; where?: string; a?: string; b?: string };
export type SchemeIssueCode =
  | "no_questions" | "no_label" | "dup_label" | "dup_id" | "no_criteria" | "no_criterion_text"
  | "criteria_sum" | "bad_group" | "group_small" | "group_max" | "bad_needs" | "total" | "rounding";

export const fmt = (units: number, scale: number) => {
  const n = units / scale;
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
};

export function schemeMax(s: Scheme) {
  let sum = 0;
  for (const q of s.questions) if (!q.group) sum += q.max;
  for (const g of s.groups) {
    const members = s.questions.filter((q) => q.group === g.id);
    if (members.length) sum += members[0].max * g.choose;
  }
  return sum;
}

/** Everything that must be true before a scheme can be published. */
export function checkScheme(s: Scheme): SchemeIssue[] {
  const out: SchemeIssue[] = [];
  if (!s.questions.length) out.push({ code: "no_questions" });
  const labels = new Set<string>();
  const ids = new Set<string>();
  const groups = new Map(s.groups.map((g) => [g.id, g]));
  for (const q of s.questions) {
    const where = q.label || "?";
    if (!q.label) out.push({ code: "no_label", where });
    if (labels.has(q.label.toLowerCase())) out.push({ code: "dup_label", where });
    labels.add(q.label.toLowerCase());
    if (ids.has(q.id)) out.push({ code: "dup_id", where });
    ids.add(q.id);
    if (q.group && !groups.has(q.group)) out.push({ code: "bad_group", where });
    if (!q.criteria.some((c) => c.kind === "earn")) out.push({ code: "no_criteria", where });
    if (q.criteria.some((c) => !c.text)) out.push({ code: "no_criterion_text", where });
    const earn = q.criteria.filter((c) => c.kind === "earn").reduce((n, c) => n + c.cap, 0);
    if (q.criteria.length && earn !== q.max)
      out.push({ code: "criteria_sum", where, a: fmt(earn, s.scale), b: fmt(q.max, s.scale) });
    const seen = new Set<string>();
    for (const c of q.criteria) {
      if (seen.has(c.id)) out.push({ code: "dup_id", where });
      // Requiring an earlier earning row keeps dependencies acyclic.
      if (c.needs && !q.criteria.some((d) => d.id === c.needs && d.kind === "earn" && seen.has(d.id)))
        out.push({ code: "bad_needs", where });
      seen.add(c.id);
    }
  }
  if (new Set(s.groups.map((g) => g.id)).size !== s.groups.length) out.push({ code: "dup_id" });
  for (const g of s.groups) {
    const m = s.questions.filter((q) => q.group === g.id);
    if (m.length <= g.choose) out.push({ code: "group_small", where: g.label });
    if (new Set(m.map((q) => q.max)).size > 1) out.push({ code: "group_max", where: g.label });
  }
  if (s.rounding === "half" && s.scale === 1) out.push({ code: "rounding" });
  const max = schemeMax(s);
  if (s.questions.length && max !== s.total)
    out.push({ code: "total", a: fmt(max, s.scale), b: fmt(s.total, s.scale) });
  return out;
}

/** Question ids whose marking meaning differs between two versions. */
export function changedQuestions(a: Scheme, b: Scheme): { changed: string[]; removed: string[]; added: string[]; rules: boolean } {
  const before = new Map(a.questions.map((q) => [q.id, q]));
  const after = new Map(b.questions.map((q) => [q.id, q]));
  const rules =
    a.scale !== b.scale || a.rounding !== b.rounding || a.total !== b.total ||
    JSON.stringify(a.groups) !== JSON.stringify(b.groups);
  return {
    changed: [...after.keys()].filter(
      (k) => before.has(k) && (a.scale !== b.scale || JSON.stringify(before.get(k)) !== JSON.stringify(after.get(k))),
    ),
    removed: [...before.keys()].filter((k) => !after.has(k)),
    added: [...after.keys()].filter((k) => !before.has(k)),
    rules,
  };
}
