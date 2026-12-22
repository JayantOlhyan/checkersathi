import type { Scheme } from "./scheme";
import type { Decision } from "./scoring";

/** The one canonical 10-mark paper used on the landing page, in the demo, in tests and in the seed. */
export const SAMPLE_SCHEME: Scheme = {
  scale: 1, total: 10, rounding: "none",
  groups: [{ id: "g4", label: "Q4", choose: 1, rule: "first" }],
  questions: [
    { id: "Q1", label: "Q1", text: "Simplify 3x + 2x", max: 1, group: null, key: null, answer: "5x",
      criteria: [{ id: "q1a", text: "Adds like terms to get 5x", cap: 1, kind: "earn", needs: null }] },
    { id: "Q2", label: "Q2", text: "Solve x − 4 = 9", max: 2, group: null, key: null, answer: "x = 13",
      criteria: [
        { id: "q2a", text: "Adds 4 to both sides", cap: 1, kind: "earn", needs: null },
        { id: "q2b", text: "x = 13", cap: 1, kind: "earn", needs: null },
      ] },
    { id: "Q3", label: "Q3", text: "Solve 2x + 3 = 11", max: 3, group: null, key: null, answer: "x = 4",
      criteria: [
        { id: "isolate", text: "Isolates 2x: 2x = 11 − 3", cap: 1, kind: "earn", needs: null },
        { id: "simplify", text: "Simplifies to 2x = 8", cap: 1, kind: "earn", needs: null },
        { id: "result", text: "Final value: x = 4", cap: 1, kind: "earn", needs: null },
      ] },
    { id: "Q4A", label: "Q4 A", text: "Factorise x² − 5x + 6", max: 4, group: "g4", key: null, answer: "(x − 2)(x − 3)",
      criteria: [
        { id: "q4a1", text: "Splits the middle term: −2x − 3x", cap: 1, kind: "earn", needs: null },
        { id: "q4a2", text: "Groups the terms", cap: 1, kind: "earn", needs: null },
        { id: "q4a3", text: "Takes out the common factor", cap: 1, kind: "earn", needs: null },
        { id: "q4a4", text: "(x − 2)(x − 3)", cap: 1, kind: "earn", needs: null },
      ] },
    { id: "Q4B", label: "Q4 B", text: "Expand (x + 2)(x + 3)", max: 4, group: "g4", key: null, answer: "x² + 5x + 6",
      criteria: [
        { id: "q4b1", text: "Multiplies x by both terms", cap: 1, kind: "earn", needs: null },
        { id: "q4b2", text: "Multiplies 2 by both terms", cap: 1, kind: "earn", needs: null },
        { id: "q4b3", text: "Adds like terms", cap: 1, kind: "earn", needs: null },
        { id: "q4b4", text: "x² + 5x + 6", cap: 1, kind: "earn", needs: null },
      ] },
  ],
};

const full = (qid: string): Decision => ({
  marks: Object.fromEntries(SAMPLE_SCHEME.questions.find((q) => q.id === qid)!.criteria.map((c) => [c.id, c.cap])),
  blank: false, counts: null, option: null, confirmed: true, flag: null,
});
/** Roll 07. The last line of Q3 is wrong (x = 5) unless `fixed`. */
export const sampleDecisions = (fixed = false): Record<string, Decision> => ({
  Q1: full("Q1"), Q2: full("Q2"),
  Q3: { ...full("Q3"), marks: { isolate: 1, simplify: 1, result: fixed ? 1 : 0 } },
  Q4A: full("Q4A"),
  Q4B: { marks: {}, blank: true, counts: null, option: null, confirmed: true, flag: null },
});
