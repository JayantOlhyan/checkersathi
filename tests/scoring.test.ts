import { describe, expect, it } from "vitest";
import { SAMPLE_SCHEME, sampleDecisions } from "@/lib/sample";
import { changedQuestions, checkScheme, type Question, type Scheme } from "@/lib/scheme";
import { emptyDecision, mcqMarks, score, validateDecision, type Decision } from "@/lib/scoring";

const q = (id: string, max: number, extra: Partial<Question> = {}): Question => ({
  id, label: id, text: "", max, group: null, key: null, answer: "",
  criteria: [{ id: `${id}c`, text: "x", cap: max, kind: "earn", needs: null }], ...extra,
});
const d = (marks: Decision["marks"], extra: Partial<Decision> = {}): Decision => ({ ...emptyDecision(), marks, confirmed: true, ...extra });
const blank = d({}, { blank: true });
const s = (questions: Question[], total: number, extra: Partial<Scheme> = {}): Scheme => ({ scale: 1, total, rounding: "none", groups: [], questions, ...extra });

describe("canonical paper", () => {
  it("is a valid scheme", () => expect(checkScheme(SAMPLE_SCHEME)).toEqual([]));
  it("gives 9/10, and 10/10 when Q3 reads x = 4", () => {
    expect(score(SAMPLE_SCHEME, sampleDecisions())).toMatchObject({ total: 9, max: 10 });
    expect(score(SAMPLE_SCHEME, sampleDecisions(true)).total).toBe(10);
  });
  it("shows 2 supported and 1 pending when the last numeral is unreadable", () => {
    const dec = { ...sampleDecisions(), Q3: { ...emptyDecision(), marks: { isolate: 1, simplify: 1, result: null }, flag: "unreadable" as const } };
    const r = score(SAMPLE_SCHEME, dec);
    expect(r.total).toBeNull();
    expect(r.questions.find((x) => x.id === "Q3")!.units).toBeNull();
    expect(r.unresolved).toEqual([{ id: "Q3", label: "Q3", why: "flagged" }]);
  });
  it("never counts both OR options", () => {
    const both = { ...sampleDecisions(), Q4B: d({ q4b1: 1, q4b2: 1, q4b3: 1, q4b4: 1 }) };
    const r = score(SAMPLE_SCHEME, both);
    expect(r.total).toBe(9);
    expect(r.questions.find((x) => x.id === "Q4B")!.state).toBe("excluded");
  });
});

describe("choice groups", () => {
  const g = (rule: "first" | "best" | "teacher", choose = 2) =>
    s(["A", "B", "C"].map((i) => q(i, 5, { group: "g" })), choose * 5, { groups: [{ id: "g", label: "g", choose, rule }] });
  const dec = { A: d({ Ac: 1 }), B: d({ Bc: 5 }), C: d({ Cc: 3 }) };
  it("first", () => expect(score(g("first"), dec).total).toBe(6));
  it("best", () => expect(score(g("best"), dec).total).toBe(8));
  it("best keeps the earlier question on a tie", () => {
    const r = score(g("best", 1), { A: d({ Ac: 3 }), B: d({ Bc: 3 }), C: blank });
    expect(r.questions.map((x) => x.state)).toEqual(["counted", "excluded", "blank"]);
  });
  it("teacher choice blocks until exactly enough are picked", () => {
    expect(score(g("teacher"), dec).total).toBeNull();
    expect(score(g("teacher"), { ...dec, A: d({ Ac: 1 }, { counts: true }), C: d({ Cc: 3 }, { counts: true }) }).total).toBe(4);
  });
  it("too few attempts simply score what is there", () => expect(score(g("best"), { A: dec.A, B: blank, C: blank }).total).toBe(1));
});

describe("marks", () => {
  it("missing evidence is pending, a real zero is zero", () => {
    const one = s([q("A", 2)], 2);
    expect(score(one, {}).total).toBeNull();
    expect(score(one, { A: { ...emptyDecision(), marks: { Ac: 1 } } }).total).toBeNull();
    expect(score(one, { A: d({ Ac: 0 }) }).total).toBe(0);
    expect(score(one, { A: blank }).total).toBe(0);
  });
  it("penalties subtract but stop at zero", () => {
    const p = s([q("A", 2, { criteria: [{ id: "a", text: "x", cap: 2, kind: "earn", needs: null }, { id: "p", text: "unit", cap: 3, kind: "penalty", needs: null }] }), q("B", 1)], 3);
    expect(score(p, { A: d({ a: 2, p: 1 }), B: d({ Bc: 1 }) }).total).toBe(2);
    expect(score(p, { A: d({ a: 2, p: 3 }), B: d({ Bc: 1 }) }).total).toBe(1);
  });
  it("rounds once, at the end, half up", () => {
    const qs = [q("A", 4), q("B", 4)];
    const dec = { A: d({ Ac: 1 }), B: d({ Bc: 1 }) }; // 0.25 + 0.25
    expect(score(s(qs, 8, { scale: 4 }), dec).total).toBe(2);
    expect(score(s(qs, 8, { scale: 4, rounding: "whole" }), dec).total).toBe(4);
    expect(score(s(qs, 8, { scale: 4, rounding: "half" }), { ...dec, B: d({ Bc: 0 }) }).total).toBe(2);
  });
  it("rejects instead of clamping", () => {
    const a = q("A", 2, { criteria: [{ id: "m", text: "", cap: 1, kind: "earn", needs: null }, { id: "r", text: "", cap: 1, kind: "earn", needs: "m" }] });
    expect(() => validateDecision(a, d({ m: 2, r: 0 }))).toThrow();
    expect(() => validateDecision(a, d({ m: 1, zz: 1 }))).toThrow();
    expect(() => validateDecision(a, d({ m: 0, r: 1 }))).toThrow(/needs/);
    expect(() => validateDecision(a, d({ m: 1 }))).toThrow(/every row/);
    expect(() => validateDecision(a, d({ m: 1, r: 1 }, { flag: "cropped" }))).toThrow(/flag/);
    expect(() => validateDecision(a, d({ m: 1 }, { blank: true }))).toThrow(/blank/);
  });
  it("compares MCQ options exactly", () => {
    const m = q("A", 1, { key: "B" });
    expect(mcqMarks(m, " b ")).toEqual({ Ac: 1 });
    expect(mcqMarks(m, "D")).toEqual({ Ac: 0 });
  });
});

describe("scheme checks", () => {
  const codes = (x: Scheme) => checkScheme(x).map((i) => i.code);
  it("finds a wrong total, duplicate labels and unbalanced rows", () => {
    expect(codes(s([q("A", 2)], 3))).toContain("total");
    expect(codes(s([q("A", 2), { ...q("B", 1), label: "a" }], 3))).toContain("dup_label");
    expect(codes(s([q("A", 2, { criteria: [{ id: "c", text: "x", cap: 1, kind: "earn", needs: null }] })], 2))).toContain("criteria_sum");
    expect(codes(s([q("A", 2, { group: "g" })], 2, { groups: [{ id: "g", label: "g", choose: 1, rule: "best" }] }))).toContain("group_small");
  });
  it("reports only what changed", () => {
    const b = structuredClone(SAMPLE_SCHEME);
    b.questions[2].criteria[2].text = "Final value x = 4, checked";
    expect(changedQuestions(SAMPLE_SCHEME, b)).toEqual({ changed: ["Q3"], removed: [], added: [], rules: false });
  });
});
