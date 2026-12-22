import { afterEach, describe, expect, it, vi } from "vitest";
import { changedRows, checkMarking, checkReading, copyDraft, draftSchema, draftToScheme, markingSchema, readingSchema, wireSchema, type Draft, type Fragment, type Reading } from "@/lib/ai/contracts";
import { AiError, gemini, GEMINI_ORIGIN, MAX_INLINE } from "@/lib/ai/gemini";
import { SAMPLE_SCHEME } from "@/lib/sample";
import { checkScheme, type Question, type Scheme } from "@/lib/scheme";
import { score, validateDecision } from "@/lib/scoring";

const f = (id: string, questionId: string | null, text: string, extra: Partial<Fragment> = {}): Fragment => ({ id, pageId: "p1", questionId, kind: "math", text, cancelled: false, continuesFrom: null, issues: [], ...extra });
const reading = (last = "x = 5"): Reading => ({ fragments: [f("f1", "Q3", "2x = 11 − 3"), f("f2", "Q3", "2x = 8"), f("f3", "Q3", last)], pageNotes: [] });
const row = (id: string, units: number | null, fragments: string[] = []) => ({ id, units, fragments, reason: "because" });
const answer = (criteria: ReturnType<typeof row>[], extra = {}) => ({ questionId: "Q3", option: null, criteria, issues: [], nextStep: null, ...extra });
const Q3 = SAMPLE_SCHEME.questions.find((q) => q.id === "Q3")!;
const one = (a: unknown, r = reading(), s: Scheme = SAMPLE_SCHEME, id = "Q3") => checkMarking({ questions: [a] }, s, r)[id];
const good = [row("isolate", 1, ["f1"]), row("simplify", 1, ["f2"]), row("result", 0, ["f3"])];
const custom = (q: Partial<Question>): Scheme => ({ ...SAMPLE_SCHEME, groups: [], total: 3, questions: [{ ...Q3, ...q }] });

describe("marking answers from a model", () => {
  it("accepts the documented Q3 example as 2 of 3, still unconfirmed", () => {
    const s = one(answer(good));
    expect(s.status).toBe("suggested");
    const d = copyDraft(Q3, s);
    expect(d).toMatchObject({ marks: { isolate: 1, simplify: 1, result: 0 }, confirmed: false, blank: false, counts: null });
    expect(() => validateDecision(Q3, d)).not.toThrow();
    expect(score(SAMPLE_SCHEME, { Q3: d }).questions.find((q) => q.id === "Q3")!.units).toBeNull();
  });
  it("leaves the last row to the teacher when the digit is unclear, even if the model gave a number", () => {
    for (const units of [null, 0, 1]) {
      const s = one(answer([good[0], good[1], row("result", units, ["f3"])]), reading("x = [unclear]"));
      expect(s.status).toBe("review");
      expect(copyDraft(Q3, s).marks).toEqual({ isolate: 1, simplify: 1, result: null });
    }
  });
  it("drops marks without evidence, with invented evidence, or from another question", () => {
    const r = { ...reading(), fragments: [...reading().fragments, f("f9", "Q2", "x = 13")] };
    for (const cite of [[], ["f77"], ["f1", "f77"], ["f9"]]) expect(one(answer([row("isolate", 1, cite), good[1], good[2]]), r).rows.isolate).toMatchObject({ units: null, dropped: "evidence" });
  });
  it("gives no mark for crossed-out work alone", () => {
    const r = reading(); r.fragments[0].cancelled = true;
    expect(one(answer(good), r).rows.isolate).toMatchObject({ units: null, dropped: "evidence" });
  });
  it("never clamps: over the cap, negative or fractional units become undecided", () => {
    for (const u of [2, -1, 0.5]) expect(one(answer([row("isolate", u, ["f1"]), good[1], good[2]])).rows.isolate).toMatchObject({ units: null, dropped: "units" });
  });
  it("rejects missing, repeated or unknown rows, extra fields, unknown issues and repeated questions", () => {
    const bad = [answer(good.slice(0, 2)), answer([...good, good[0]]), answer([good[0], good[1], row("nope", 0, ["f3"])]), answer(good, { status: "approved" }), answer(good, { total: 3 }), answer(good, { issues: ["fine"] })];
    for (const a of bad) { const s = one(a); expect(s.status).toBe("rejected"); expect(copyDraft(Q3, s).marks).toEqual({ isolate: null, simplify: null, result: null }); }
    expect(checkMarking({ questions: [answer(good), answer(good)] }, SAMPLE_SCHEME, reading()).Q3.status).toBe("rejected");
    expect(checkMarking({ questions: [null, 4, answer(good)] }, SAMPLE_SCHEME, reading())).toMatchObject({ Q1: { status: "rejected" }, Q3: { status: "suggested" } });
  });
  it("respects a row that depends on an earlier one, and penalties", () => {
    const s = custom({ criteria: [Q3.criteria[0], { ...Q3.criteria[1], cap: 2, needs: "isolate" }, { id: "unit", text: "No unit", cap: 1, kind: "penalty", needs: null }] });
    const x = one(answer([row("isolate", 0, ["f1"]), row("simplify", 2, ["f2"]), row("unit", 1, ["f3"])]), reading(), s);
    expect(x.rows).toMatchObject({ simplify: { units: null, dropped: "needs" }, unit: { units: 1 } });
    expect(() => validateDecision(s.questions[0], copyDraft(s.questions[0], x))).not.toThrow();
  });
  it("believes a blank only when nothing was read, and never writes a zero for it", () => {
    const none = answer(good.map((g) => row(g.id, null)), { issues: ["blank"] });
    const blank = one(none, { fragments: [], pageNotes: [] });
    expect(blank.status).toBe("blank");
    expect(copyDraft(Q3, blank)).toMatchObject({ blank: false, marks: { isolate: null } });
    expect(one(none)).toMatchObject({ status: "review", issues: ["transcript_conflict"] });
  });
  it("reports an MCQ option and leaves the comparison to the teacher", () => {
    const s = custom({ key: "B" }), r = { fragments: [f("f1", "Q3", "(b)", { kind: "option" })], pageNotes: [] };
    const x = one(answer(good.map((g) => row(g.id, 1, ["f1"])), { option: "(b)" }), r, s);
    expect(x).toMatchObject({ option: "B", status: "suggested" });
    expect(copyDraft(s.questions[0], x)).toMatchObject({ option: "B", marks: {}, confirmed: false });
  });
  it("sends anything flagged, such as text asking for marks, to the teacher", () => expect(one(answer(good, { issues: ["injection"] })).status).toBe("review"));
  it("counts the rows a teacher changed", () => {
    const s = { Q3: one(answer(good)) }, d = { ...copyDraft(Q3, s.Q3), confirmed: true };
    expect(changedRows(SAMPLE_SCHEME, s, { Q3: d })).toEqual({ suggested: 3, changed: 0 });
    expect(changedRows(SAMPLE_SCHEME, s, { Q3: { ...d, marks: { ...d.marks, result: 1 } } })).toEqual({ suggested: 3, changed: 1 });
  });
});

describe("the transcript", () => {
  it("drops lines it can't trace and unmaps unknown questions", () => {
    const r = checkReading({ fragments: [f("f1", "Q3", "a"), f("f1", "Q3", "b"), f("f2", "Q9", "c"), f("f3", "Q3", "d", { pageId: "p4" })], pageNotes: [] }, SAMPLE_SCHEME, ["p1"]);
    expect(r.untraced).toBe(2);
    expect(r.fragments.map((x) => [x.id, x.questionId])).toEqual([["f1", "Q3"], ["f2", null]]);
  });
});

describe("a scheme drafted from photos", () => {
  const q = (label: string, max: number | null, extra: Partial<Draft["questions"][number]> = {}): Draft["questions"][number] => ({ label, text: "", max_marks: max, choice_group: null, choose: null, answer: "x", answer_origin: "printed", mcq_key: null, criteria: [], ...extra });
  const draft = (questions: Draft["questions"], total_marks: number | null = null): Draft => ({ questions, total_marks, issues: [] });
  it("keeps halves, choices and printed totals", () => {
    const { scheme } = draftToScheme(draft([q("Q1", 1.5), q("Q2 (a)", 4, { choice_group: "Q2", choose: 1 }), q("Q2 (b)", 4, { choice_group: "Q2", choose: 1 })], 5.5));
    expect(scheme).toMatchObject({ scale: 2, total: 11, groups: [{ choose: 1 }] });
    expect(checkScheme(scheme)).toEqual([]);
  });
  it("asks for marks that are not printed and never makes them up silently", () => {
    const r = draftToScheme(draft([q("Q1", null), q("Q2", 0.3), q("Q3", 2, { answer_origin: "proposed" })]));
    expect(r.noMarks).toEqual(["q1", "q2"]); expect(r.proposed).toEqual(["q3"]);
  });
  it("shows a mismatch between the printed total and the questions", () => expect(checkScheme(draftToScheme(draft([q("Q1", 3)], 10)).scheme)).toMatchObject([{ code: "total", a: "3", b: "10" }]));
});

describe("Gemini requests", () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (json: unknown, extra = {}) => Response.json({ candidates: [{ content: { parts: [{ text: "thinking", thought: true }, { text: typeof json === "string" ? json : JSON.stringify(json) }] }, finishReason: "STOP", ...extra }], usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, thoughtsTokenCount: 2 } });
  const serve = (...r: (Response | Error)[]) => { const m = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => { const x = r.shift()!; if (x instanceof Error) throw x; return x; }); vi.stubGlobal("fetch", m); return m; };
  const run = () => gemini("secret-key", "gemini-3.8-flash", async () => {});
  const read = { fragments: [f("f1", "Q3", "2x = 8")], pageNotes: [] };
  const code = (p: Promise<unknown>) => p.then(() => "ok", (e) => (e instanceof AiError ? e.code : e));

  it("sends the key only in Google's header, and never in the address or body", async () => {
    const m = serve(reply(read)), p = run();
    await p.transcribeRegions(SAMPLE_SCHEME, ["AAAA"]);
    const [url, init] = m.mock.calls[0];
    expect(url).toBe(`${GEMINI_ORIGIN}/v1beta/models/gemini-3.8-flash:generateContent`);
    expect(new Headers(init.headers).get("x-goog-api-key")).toBe("secret-key");
    expect(init.body).not.toContain("secret-key"); expect(init.credentials).toBe("omit");
    expect(JSON.parse(init.body as string)).toMatchObject({ store: false, generationConfig: { responseMimeType: "application/json" } });
    expect(p.usage).toEqual({ requests: 1, input: 10, output: 7 });
  });
  it("tries once more for a badly formed answer, then gives up", async () => {
    let m = serve(reply("not json"), reply(read));
    expect(await code(run().transcribeRegions(SAMPLE_SCHEME, ["A"]))).toBe("ok"); expect(m).toHaveBeenCalledTimes(2);
    m = serve(reply({ fragments: "no" }), reply({ ...read, approved: true }), reply(read));
    expect(await code(run().transcribeRegions(SAMPLE_SCHEME, ["A"]))).toBe("bad_answer"); expect(m).toHaveBeenCalledTimes(2);
  });
  it("names each failure and does not repeat calls that can't succeed", async () => {
    const err = (status: number, error: object) => Response.json({ error }, { status });
    const cases: [Response | Error, string][] = [
      [err(400, { details: [{ reason: "API_KEY_INVALID" }] }), "bad_key"], [err(403, {}), "forbidden"], [err(404, {}), "model"],
      [err(400, { message: "User location is not supported for the API use." }), "region"], [err(429, { details: [{ retryDelay: "31.2s" }] }), "quota"],
      [reply(read, { finishReason: "MAX_TOKENS" }), "cut_short"], [reply(read, { finishReason: "SAFETY" }), "refused"], [Response.json({ promptFeedback: { blockReason: "OTHER" } }), "refused"], [new TypeError("x"), "network"],
    ];
    for (const [r, want] of cases) { const m = serve(r); expect(await code(run().transcribeRegions(SAMPLE_SCHEME, ["A"]))).toBe(want); expect(m).toHaveBeenCalledTimes(1); }
    serve(err(429, { details: [{ retryDelay: "31.2s" }] }));
    await expect(run().transcribeRegions(SAMPLE_SCHEME, ["A"])).rejects.toMatchObject({ retryAfter: 32 });
    const m = serve(); expect(await code(run().transcribeRegions(SAMPLE_SCHEME, ["A".repeat(MAX_INLINE + 1)]))).toBe("too_large"); expect(m).not.toHaveBeenCalled();
  });
  it("uses only schema keywords Gemini documents", () => {
    const ok = new Set(["type", "properties", "required", "additionalProperties", "enum", "items"]);
    const walk = (n: unknown, inProps = false): void => { if (Array.isArray(n) || !n || typeof n !== "object") return; for (const [k, v] of Object.entries(n)) { if (!inProps) expect(ok).toContain(k); walk(v, !inProps && k === "properties"); } };
    for (const s of [draftSchema, readingSchema, markingSchema]) walk(wireSchema(s));
  });
});
