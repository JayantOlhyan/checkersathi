import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { asSystem } from "./db";
import { AppError } from "./errors";

export const CODE_MINUTES = 10;
export const RESEND_SECONDS = 30;
export const SESSION_DAYS = 30;
export const TERMS_VERSION = "2026-12-22";

const g = globalThis as { __checkerSecret?: string };
function secret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === "production" && !localCodes()) throw new Error("AUTH_SECRET is required in production");
  if (g.__checkerSecret) return g.__checkerSecret;
  const f = path.join(process.cwd(), ".data/secret");
  if (!fs.existsSync(f)) {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, randomBytes(32).toString("hex"), { mode: 0o600 });
  }
  return (g.__checkerSecret = fs.readFileSync(f, "utf8"));
}
/** Sign-in codes are printed in the terminal in development, or when LOCAL_SIGNIN=1 is set on purpose. */
export const localCodes = () => !process.env.SMTP_URL && (process.env.NODE_ENV !== "production" || process.env.LOCAL_SIGNIN === "1");
export const emailOn = () => !!process.env.SMTP_URL || localCodes();
const mac = (s: string) => createHmac("sha256", secret()).update(s).digest("hex");

async function send(email: string, code: string) {
  if (process.env.SMTP_URL) {
    const { createTransport } = await import("nodemailer");
    await createTransport(process.env.SMTP_URL).sendMail({
      from: process.env.MAIL_FROM, to: email, subject: `${code} is your CheckerSathi code`,
      text: `Your CheckerSathi sign-in code is ${code}. It works for ${CODE_MINUTES} minutes.\n\nआपका CheckerSathi कोड ${code} है। यह ${CODE_MINUTES} मिनट तक चलेगा।\n\nIf you did not ask for this, ignore this email.`,
    });
  } else console.log(`\n  CheckerSathi sign-in code for ${email}: ${code}\n`);
}

/** The reply is the same whether or not an account exists. */
export async function requestCode(email: string, ip: string) {
  if (!emailOn()) throw new AppError(503, "email_unavailable");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const wait = await asSystem(async (q) => {
    await q("select pg_advisory_xact_lock(hashtext($1))", [email]);
    await q("delete from checker.login_codes where created_at < now() - interval '1 day'");
    const [r] = await q<{ last: number | null; n: number; ips: number }>(
      `select (select extract(epoch from now() - max(created_at))::float from checker.login_codes where email=$1) as last,
              (select count(*)::int from checker.login_codes where email=$1 and created_at > now() - interval '1 hour') as n,
              (select count(*)::int from checker.login_codes where ip_hash=$2 and created_at > now() - interval '1 hour') as ips`, [email, mac(ip)]);
    if (r.last !== null && r.last < RESEND_SECONDS) return Math.ceil(RESEND_SECONDS - r.last);
    if (r.n >= 6 || r.ips >= 60) return 3600;
    await q("update checker.login_codes set consumed_at = now() where email=$1 and consumed_at is null", [email]);
    await q("insert into checker.login_codes (email, code_hash, ip_hash, expires_at) values ($1,$2,$3, now() + make_interval(mins => $4))",
      [email, mac(`${email}:${code}`), mac(ip), CODE_MINUTES]);
    return 0;
  });
  if (wait) throw new AppError(429, "slow_down", { retry_after: wait });
  await send(email, code);
  return { resend_in: RESEND_SECONDS, expires_in: CODE_MINUTES * 60, local: localCodes() };
}

/** Checks and burns a code. Five wrong tries burn it too. */
export async function checkCode(email: string, code: string): Promise<"ok" | "code_wrong" | "code_expired"> {
  return asSystem(async (q) => {
    const [r] = await q<{ id: string; code_hash: string; attempts: number; expired: boolean }>(
      "select id, code_hash, attempts, expires_at < now() as expired from checker.login_codes where email=$1 and consumed_at is null order by created_at desc limit 1 for update", [email]);
    if (!r || r.expired || r.attempts >= 5) return "code_expired";
    if (!timingSafeEqual(Buffer.from(r.code_hash), Buffer.from(mac(`${email}:${code}`)))) {
      await q("update checker.login_codes set attempts = attempts + 1 where id=$1", [r.id]);
      return "code_wrong";
    }
    await q("update checker.login_codes set consumed_at = now() where id=$1", [r.id]);
    return "ok";
  });
}

/** `googleSub` is set when Google vouched for the email instead of a code. */
export async function openSession(email: string, device: string, terms: boolean, googleSub?: string) {
  const token = randomBytes(32).toString("base64url");
  await asSystem(async (q) => {
    const [made] = await q<{ id: string }>("insert into checker.users (email) values ($1) on conflict (email) do nothing returning id", [email]);
    const id = made?.id ?? (await q<{ id: string }>("select id from checker.users where email=$1", [email]))[0].id;
    if (made) {
      const [w] = await q<{ id: string }>("insert into checker.workspaces (name) values ('My classes') returning id");
      await q("insert into checker.memberships (workspace_id, user_id, role) values ($1,$2,'lead')", [w.id, id]);
    }
    // Open their own workspace when there is exactly one. Otherwise they choose.
    const [own] = await q<{ id: string }>("select (array_agg(s.id))[1] as id from checker.spaces_of($1) s where s.kind = 'private' having count(*) = 1", [id]);
    if (terms) await q("update checker.users set terms_version=$2, terms_at=now() where id=$1 and terms_version is distinct from $2", [id, TERMS_VERSION]);
    if (googleSub) await q("update checker.users set google_sub=$2 where id=$1 and google_sub is null", [id, googleSub]);
    await q("delete from checker.sessions where expires_at < now()");
    await q("insert into checker.sessions (token_hash, user_id, device, expires_at, via, workspace_id) values ($1,$2,$3, now() + make_interval(days => $4), $5, $6)",
      [mac(token), id, device.slice(0, 200), SESSION_DAYS, googleSub ? "google" : "code", own?.id ?? null]);
  });
  return token;
}

export type User = {
  id: string; email: string; name: string; ui_locale: "en" | "hi"; feedback_locale: "en" | "hi";
  onboarding: { step: number; subjects?: string; increment?: 1 | 2 | 4 }; onboarded_at: Date | null; terms_version: string | null;
  /** The workspace this session has open. Null when none is chosen, or when access to it ended. */
  space: Space | null; spaces: Space[];
};
export type Space = { id: string; name: string; kind: "private" | "school" };
/** Off by default. Turning it off closes every school at once and leaves private workspaces untouched. */
export const schoolsOn = () => process.env.SCHOOLS === "1";
export const spacesOf = (user: string) => asSystem((q) => q<Space>("select id, name, kind from checker.spaces_of($1) where kind = 'private' or $2 order by kind, name, id", [user, schoolsOn()]));
/** Changes the workspace of this one session. Other devices keep theirs. */
export const openSpace = (token: string, user: string, space: string) => asSystem(async (q) => {
  const [s] = await q<{ id: string }>("select id from checker.spaces_of($1) where id = $2 and (kind = 'private' or $3)", [user, space, schoolsOn()]);
  if (!s) throw new AppError(404, "not_found");
  await q("update checker.sessions set workspace_id = $3 where token_hash = $1 and user_id = $2", [mac(token), user, s.id]);
  return s;
});
export async function userFor(token: string | undefined): Promise<User | null> {
  if (!token) return null;
  const [u] = await asSystem((q) => q<User & { workspace_id: string | null }>(
    `select s.workspace_id, u.id, u.email, u.name, u.ui_locale, u.feedback_locale, u.onboarding, u.onboarded_at, u.terms_version
       from checker.sessions s join checker.users u on u.id = s.user_id where s.token_hash=$1 and s.expires_at > now()`, [mac(token)]));
  if (!u) return null;
  const { workspace_id, ...user } = u;
  const spaces = await spacesOf(u.id);
  return { ...user, spaces, space: spaces.find((w) => w.id === workspace_id) ?? null };
}
/** True just after signing in with Google: proof enough to delete the account without an emailed code. */
export const freshGoogle = async (token: string | undefined, minutes: number) => !!token && (await asSystem((q) => q(
  "select 1 from checker.sessions where token_hash=$1 and via='google' and created_at > now() - make_interval(mins => $2)", [mac(token), minutes]))).length > 0;
export const closeSession = (token: string, everywhere: boolean) => asSystem((q) => everywhere
  ? q("delete from checker.sessions where user_id = (select user_id from checker.sessions where token_hash=$1)", [mac(token)])
  : q("delete from checker.sessions where token_hash=$1", [mac(token)]));
/** Only same-site paths. "//evil", "/\\evil" and absolute URLs fall back. */
export const safePath = (p: unknown, fallback = "/app") =>
  typeof p === "string" && /^\/(?![/\\])[^\\\u0000-\u001f]*$/.test(p) ? p : fallback;
