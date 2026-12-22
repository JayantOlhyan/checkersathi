import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { asSystem } from "./db";
import { AppError } from "./errors";

/** Tests run a stand-in for Google. It is honoured only where sign-in codes may be printed, never on a public server. */
const standIn = () => (process.env.LOCAL_SIGNIN === "1" ? process.env.GOOGLE_STANDIN : undefined);
export const googleOn = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const FLOW = "cs_google";
export const REAUTH_MINUTES = 10;

export const flowSchema = z.object({ state: z.string(), nonce: z.string(), verifier: z.string(), next: z.string() });
export type Flow = z.infer<typeof flowSchema>;
const rand = () => randomBytes(32).toString("base64url");
export const newFlow = (next: string): Flow => ({ state: rand(), nonce: rand(), verifier: rand(), next });

export function authUrl(flow: Flow, redirect: string) {
  const u = new URL(standIn() ? `${standIn()}/auth` : "https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirect, response_type: "code", scope: "openid email",
    state: flow.state, nonce: flow.nonce, prompt: "select_account",
    code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"), code_challenge_method: "S256",
  }).toString();
  return u.toString();
}

const claims = z.object({
  iss: z.enum(["https://accounts.google.com", "accounts.google.com"]), aud: z.string(), exp: z.number(), nonce: z.string(),
  sub: z.string().min(1).max(255), email: z.email().max(200).transform((s) => s.toLowerCase()), email_verified: z.boolean(), hd: z.string().optional(),
});
export type Claims = z.infer<typeof claims>;

/** Reads the token Google returned to this server over TLS. That channel is why the signature is not checked again (OpenID Connect Core 3.1.3.7). */
export function readIdToken(token: string, nonce: string, now = Date.now()): Claims {
  let raw: unknown;
  try { raw = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")); } catch { throw new AppError(400, "google_failed"); }
  const c = claims.safeParse(raw);
  if (!c.success || c.data.aud !== process.env.GOOGLE_CLIENT_ID || c.data.exp * 1000 < now || c.data.nonce !== nonce) throw new AppError(400, "google_failed");
  return c.data;
}

export async function exchange(code: string, flow: Flow, redirect: string): Promise<Claims> {
  const res = await fetch(standIn() ? `${standIn()}/token` : "https://oauth2.googleapis.com/token", {
    method: "POST", signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirect, grant_type: "authorization_code", code_verifier: flow.verifier,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { id_token?: unknown };
  if (!res.ok || typeof body.id_token !== "string") throw new AppError(400, "google_failed");
  return readIdToken(body.id_token, flow.nonce);
}

/**
 * The account email this Google account may open. Google vouches for an address only when it runs the mailbox:
 * gmail.com, or a Workspace domain (hd). Any other address must use an emailed code.
 */
export async function emailFor(c: Claims): Promise<string> {
  const domain = c.email.split("@")[1];
  return asSystem(async (q) => {
    const [known] = await q<{ email: string }>("select email from checker.users where google_sub=$1", [c.sub]);
    if (known) return known.email;
    if (!c.email_verified || !(domain === "gmail.com" || domain === "googlemail.com" || c.hd?.toLowerCase() === domain)) throw new AppError(403, "google_email");
    const [same] = await q<{ google_sub: string | null }>("select google_sub from checker.users where email=$1", [c.email]);
    // The address now belongs to a different Google account than the one that opened this account.
    if (same?.google_sub) throw new AppError(403, "google_other");
    return c.email;
  });
}
