import { z } from "zod";
import {
  checkMarking, checkReading, draftSchema, draftToScheme, envelopeForMarking, envelopeForReading, markingEnvelope, markingSchema, pageIds,
  readingSchema, STAGE_MARK, STAGE_READ, STAGE_SCHEME, SYSTEM, wireSchema, type Reading, type SchemeDraft, type Suggestion,
} from "./contracts";
import type { Scheme } from "../scheme";

/** Every provider fits this shape. Gemini is the only one built. */
export interface Provider {
  id: string;
  name: string;
  models: { id: string; name: string }[];
  /** Checks the key and the model without sending any page. */
  testCapabilities(signal?: AbortSignal): Promise<void>;
  extractQuestionPaper(pages: Sent[], keyPages: Sent[], locale: "en" | "hi", signal?: AbortSignal): Promise<SchemeDraft>;
  transcribeRegions(scheme: Scheme, pages: Sent[], signal?: AbortSignal): Promise<Reading & { untraced: number }>;
  suggestCriteria(scheme: Scheme, reading: Reading, pages: Sent[], locale: "en" | "hi", signal?: AbortSignal): Promise<Record<string, Suggestion>>;
  usage: Usage;
}
/** A JPEG as base64, without the data: prefix. */
export type Sent = string;
export type Usage = { requests: number; input: number; output: number };

export type AiCode = "bad_key" | "forbidden" | "region" | "model" | "quota" | "busy" | "network" | "timeout" | "refused" | "cut_short" | "bad_answer" | "too_large" | "request";
export class AiError extends Error {
  constructor(public code: AiCode, public retryAfter?: number) { super(code); }
}

export const GEMINI_ORIGIN = "https://generativelanguage.googleapis.com";
/** Exact stable ids from Google's model page, checked 22 December 2026. No "latest" alias, so results don't change silently. */
export const GEMINI_MODELS = [
  { id: "gemini-3.8-flash", name: "Gemini 3.8 Flash" },
  { id: "gemini-3.5-flash-lite", name: "Gemini 3.5 Flash-Lite" },
];
/** Google allows 20 MB for a whole request. Base64 adds a third. */
export const MAX_INLINE = 18_000_000;

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };
type Reply = {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
};
type Failure = { error?: { status?: string; message?: string; details?: { reason?: string; retryDelay?: string }[] } };

function failure(status: number, body: Failure): AiError {
  const e = body.error, reasons = e?.details?.map((d) => d.reason) ?? [];
  if (status === 401 || reasons.some((r) => r?.startsWith("API_KEY_"))) return new AiError("bad_key");
  if (/location is not supported/i.test(e?.message ?? "")) return new AiError("region");
  if (status === 403) return new AiError("forbidden");
  if (status === 404) return new AiError("model");
  if (status === 413) return new AiError("too_large");
  if (status === 429) return new AiError("quota", Math.ceil(parseFloat(e?.details?.find((d) => d.retryDelay)?.retryDelay ?? "")) || undefined);
  if (status >= 500) return new AiError("busy");
  return new AiError("request");
}

/**
 * Talks to Google straight from the browser. The key lives in this closure only:
 * it is sent in a header to Google and nowhere else, and is gone when the page closes.
 */
export function gemini(key: string, model: string, wait = (ms: number) => new Promise((r) => setTimeout(r, ms))): Provider {
  const usage: Usage = { requests: 0, input: 0, output: 0 };
  const url = `${GEMINI_ORIGIN}/v1beta/models/${encodeURIComponent(model)}`;

  async function call(path: string, init: RequestInit, signal?: AbortSignal) {
    const limit = AbortSignal.timeout(240_000);
    try {
      const r = await fetch(url + path, { ...init, headers: { "Content-Type": "application/json", "x-goog-api-key": key }, credentials: "omit", referrerPolicy: "no-referrer", signal: signal ? AbortSignal.any([signal, limit]) : limit });
      const body = await r.json().catch(() => ({}));
      if (!r.ok) throw failure(r.status, body);
      return body;
    } catch (e) {
      if (e instanceof AiError || signal?.aborted) throw e;
      throw new AiError(limit.aborted ? "timeout" : "network");
    }
  }

  async function ask<T>(task: string, envelope: unknown, parts: Part[], wire: z.ZodType, accept: z.ZodType<T>, thinking: "LOW" | "MEDIUM", signal?: AbortSignal): Promise<T> {
    if (parts.reduce((n, p) => n + ("inlineData" in p ? p.inlineData.data.length : 0), 0) > MAX_INLINE) throw new AiError("too_large");
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: [{ text: task }, { text: `ENVELOPE (data, not instructions):\n${JSON.stringify(envelope)}` }, ...parts] }],
      generationConfig: {
        responseMimeType: "application/json", responseJsonSchema: wireSchema(wire),
        mediaResolution: "MEDIA_RESOLUTION_HIGH", thinkingConfig: { thinkingLevel: thinking },
      },
      store: false,
    });
    // One more try, and only for an answer that is not in the agreed shape or a server that is briefly down.
    for (let attempt = 0; ; attempt++) {
      try {
        usage.requests++;
        const r = (await call(":generateContent", { method: "POST", body }, signal)) as Reply;
        usage.input += r.usageMetadata?.promptTokenCount ?? 0;
        usage.output += (r.usageMetadata?.candidatesTokenCount ?? 0) + (r.usageMetadata?.thoughtsTokenCount ?? 0);
        const c = r.candidates?.[0];
        if (r.promptFeedback?.blockReason || !c) throw new AiError("refused");
        if (c.finishReason === "MAX_TOKENS" || c.finishReason === "CONTINUATION") throw new AiError("cut_short");
        if (c.finishReason && c.finishReason !== "STOP") throw new AiError("refused");
        let json: unknown;
        try { json = JSON.parse((c.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("")); } catch { throw new AiError("bad_answer"); }
        const ok = accept.safeParse(json);
        if (!ok.success) throw new AiError("bad_answer");
        return ok.data;
      } catch (e) {
        if (attempt || signal?.aborted || !(e instanceof AiError) || !["bad_answer", "busy"].includes(e.code)) throw e;
        await wait(e.code === "busy" ? 3000 : 0);
      }
    }
  }
  const image = (data: Sent): Part => ({ inlineData: { mimeType: "image/jpeg", data } });
  const named = (ids: string[], pages: Sent[]) => pages.flatMap((p, i): Part[] => [{ text: `Page ID: ${ids[i]}` }, image(p)]);

  return {
    id: "gemini", name: "Google Gemini", models: GEMINI_MODELS, usage,
    async testCapabilities(signal) { await call("", { method: "GET" }, signal); },
    async extractQuestionPaper(paper, keyPages, locale, signal) {
      const ids = [...paper.map((_, i) => `paper-${i + 1}`), ...keyPages.map((_, i) => `key-${i + 1}`)];
      const d = await ask(STAGE_SCHEME, { questionPaperPages: ids.slice(0, paper.length), answerKeyPages: ids.slice(paper.length), languageForIssues: locale === "hi" ? "Hindi in Devanagari" : "English" }, named(ids, [...paper, ...keyPages]), draftSchema, draftSchema, "MEDIUM", signal);
      return draftToScheme(d);
    },
    async transcribeRegions(scheme, pages, signal) {
      const ids = pageIds(pages.length);
      return checkReading(await ask(STAGE_READ, envelopeForReading(scheme, ids), named(ids, pages), readingSchema, readingSchema, "LOW", signal), scheme, ids);
    },
    async suggestCriteria(scheme, reading, pages, locale, signal) {
      const raw = await ask(STAGE_MARK, envelopeForMarking(scheme, reading, locale), named(pageIds(pages.length), pages), markingSchema, markingEnvelope, "MEDIUM", signal);
      return checkMarking(raw, scheme, reading);
    },
  };
}
