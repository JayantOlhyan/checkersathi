import { z } from "zod";
import type { Question, Scheme } from "./scheme";

/** What a teacher decided for one question. `null` marks mean "not decided", never zero. */
export const decisionSchema = z.strictObject({
  marks: z.record(z.string(), z.number().int().nullable()),
  /** The teacher looked and found no attempt. */
  blank: z.boolean(),
  /** Only used by groups with the "teacher" rule. */
  counts: z.boolean().nullable(),
  /** The option a teacher read off an MCQ. */
  option: z.string().trim().max(20).nullable(),
  confirmed: z.boolean(),
  flag: z.enum(["unreadable", "cropped", "missing_page", "key_conflict", "other"]).nullable(),
});
export type Decision = z.infer<typeof decisionSchema>;

export const emptyDecision = (): Decision => ({
  marks: {}, blank: false, counts: null, option: null, confirmed: false, flag: null,
});

export type QuestionResult = {
  id: string;
  label: string;
  max: number;
  /** Null while anything is undecided. */
  units: number | null;
  state: "pending" | "counted" | "blank" | "excluded";
};
export type Score = {
  questions: QuestionResult[];
  /** Null until every included question is confirmed and every choice is resolved. */
  total: number | null;
  /** Sum of what is confirmed so far, for display only. */
  soFar: number;
  max: number;
  unresolved: { id: string; label: string; why: "undecided" | "unconfirmed" | "flagged" | "choice" }[];
};

export class ScoringError extends Error {}

/** Checks a decision against the scheme. Throws instead of clamping. */
export function validateDecision(q: Question, d: Decision) {
  const byId = new Map(q.criteria.map((c) => [c.id, c]));
  for (const [cid, units] of Object.entries(d.marks)) {
    const c = byId.get(cid);
    if (!c) throw new ScoringError(`unknown criterion ${cid}`);
    if (units !== null && (!Number.isInteger(units) || units < 0 || units > c.cap))
      throw new ScoringError(`marks outside 0..${c.cap} for ${cid}`);
    if (units && c.kind === "earn" && c.needs && d.marks[c.needs] === 0)
      throw new ScoringError(`${cid} needs ${c.needs}`);
  }
  if (d.blank && Object.values(d.marks).some((m) => m !== null && m !== 0))
    throw new ScoringError("a blank answer cannot carry marks");
  if (d.confirmed && !d.blank && q.criteria.some((c) => d.marks[c.id] === undefined || d.marks[c.id] === null))
    throw new ScoringError("every row needs a decision before confirming");
  if (d.confirmed && d.flag) throw new ScoringError("clear the flag before confirming");
}

/** Units for one question, or null if any row is undecided. Penalties cannot push it below zero. */
export function questionUnits(q: Question, d: Decision | undefined): number | null {
  if (!d) return null;
  validateDecision(q, { ...d, confirmed: false });
  if (d.blank) return 0;
  let sum = 0;
  for (const c of q.criteria) {
    const m = d.marks[c.id];
    if (m === null || m === undefined) return null;
    sum += c.kind === "earn" ? m : -m;
  }
  if (sum > q.max) throw new ScoringError(`${q.label} exceeds its maximum`);
  return Math.max(0, sum);
}

/** Exact comparison in code on an option the teacher confirmed. */
export function mcqMarks(q: Question, option: string): Record<string, number> {
  const right = q.key !== null && option.trim().toLowerCase() === q.key.trim().toLowerCase();
  return Object.fromEntries(q.criteria.map((c) => [c.id, c.kind === "earn" ? (right ? c.cap : 0) : right ? 0 : c.cap]));
}

function round(units: number, scheme: Scheme) {
  if (scheme.rounding === "none") return units;
  const step = scheme.rounding === "whole" ? scheme.scale : scheme.scale / 2;
  return Math.floor((units + step / 2) / step) * step;
}

export function score(scheme: Scheme, decisions: Record<string, Decision | undefined>): Score {
  const unresolved: Score["unresolved"] = [];
  const results = new Map<string, QuestionResult>();

  for (const q of scheme.questions) {
    const d = decisions[q.id];
    const units = questionUnits(q, d);
    const settled = units !== null && d!.confirmed && !d!.flag;
    if (!settled)
      unresolved.push({ id: q.id, label: q.label, why: d?.flag ? "flagged" : units === null ? "undecided" : "unconfirmed" });
    results.set(q.id, {
      id: q.id, label: q.label, max: q.max,
      units: settled ? units : null,
      state: settled ? (d!.blank ? "blank" : "counted") : "pending",
    });
  }

  for (const g of scheme.groups) {
    const members = scheme.questions.filter((q) => q.group === g.id).map((q) => results.get(q.id)!);
    if (members.some((m) => m.state === "pending")) continue;
    const tried = members.filter((m) => m.state === "counted");
    if (tried.length <= g.choose) continue;
    let keep: QuestionResult[];
    if (g.rule === "first") keep = tried.slice(0, g.choose);
    // Stable sort: on a tie the earlier question counts.
    else if (g.rule === "best") keep = [...tried].sort((a, b) => b.units! - a.units!).slice(0, g.choose);
    else {
      keep = tried.filter((m) => decisions[m.id]!.counts === true);
      if (keep.length !== g.choose) {
        for (const m of tried) unresolved.push({ id: m.id, label: m.label, why: "choice" });
        continue;
      }
    }
    for (const m of tried) if (!keep.includes(m)) m.state = "excluded";
  }

  const questions = [...results.values()];
  const soFar = questions.filter((q) => q.state === "counted").reduce((n, q) => n + q.units!, 0);
  return {
    questions, soFar, max: scheme.total, unresolved,
    total: unresolved.length ? null : round(soFar, scheme),
  };
}
