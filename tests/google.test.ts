import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { freshGoogle, openSession, userFor } from "@/lib/auth-core";
import { asSystem } from "@/lib/db";
import { authUrl, emailFor, newFlow, readIdToken, type Claims } from "@/lib/google";
import { teacher } from "./helpers";

process.env.CHECKER_DB = "memory";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "";
process.env.GOOGLE_CLIENT_ID = "client-1";
process.env.GOOGLE_CLIENT_SECRET = "secret-1";
const bad = (code: string) => expect.objectContaining({ code });
const base = (over: Partial<Claims> = {}): Claims => ({ iss: "https://accounts.google.com", aud: "client-1", exp: Math.floor(Date.now() / 1000) + 600, nonce: "n", sub: randomUUID(), email: `${randomUUID()}@gmail.com`, email_verified: true, ...over });
const jwt = (c: object) => `h.${Buffer.from(JSON.stringify(c)).toString("base64url")}.s`;
const signIn = async (c: Claims) => { const t = await openSession(await emailFor(c), "test", false, c.sub); return { t, u: (await userFor(t))! }; };

describe("the token", () => {
  it("is read when it is for this app, this attempt and still valid", () => expect(readIdToken(jwt(base({ email: "A@Gmail.com" })), "n").email).toBe("a@gmail.com"));
  it.each([["another app", { aud: "x" }], ["another issuer", { iss: "https://evil.test" }], ["expired", { exp: 1 }], ["another attempt", { nonce: "m" }], ["no account number", { sub: "" }]])("is refused: %s", (_n, over) =>
    expect(() => readIdToken(jwt({ ...base(), ...over }), "n")).toThrow("google_failed"));
  it("is refused when it is junk", () => { for (const j of ["", "a", "a.b.c"]) expect(() => readIdToken(j, "n")).toThrow("google_failed"); });
  it("the address sent to Google has the challenge, never the verifier or secret", () => {
    const f = newFlow("/app"); const u = authUrl(f, "https://x.test/cb");
    expect(new URL(u).host).toBe("accounts.google.com");
    expect(u).toContain("code_challenge_method=S256"); expect(u).not.toContain(f.verifier); expect(u).not.toContain("secret-1");
  });
});
describe("which account it opens", () => {
  it("makes one, then the same one again even after the email changed", async () => {
    const c = base(); const a = await signIn(c), b = await signIn({ ...c, email: `${randomUUID()}@gmail.com` });
    expect(b.u.id).toBe(a.u.id); expect(b.u.email).toBe(c.email);
  });
  it("joins an account first opened by email code", async () => {
    const c = base(); const { id } = await teacher(c.email);
    expect((await signIn(c)).u.id).toBe(id);
  });
  it("accepts a school Workspace address, refuses one Google does not run", async () => {
    await expect(emailFor(base({ email: "t@school.test", hd: "school.test" }))).resolves.toBe("t@school.test");
    await expect(emailFor(base({ email: "t@school.test" }))).rejects.toEqual(bad("google_email"));
    await expect(emailFor(base({ email: "t@school.test", hd: "evil.test" }))).rejects.toEqual(bad("google_email"));
    await expect(emailFor(base({ email_verified: false }))).rejects.toEqual(bad("google_email"));
  });
  it("refuses a second Google account that now holds the same address", async () => {
    const c = base(); await signIn(c);
    await expect(emailFor({ ...c, sub: randomUUID() })).rejects.toEqual(bad("google_other"));
  });
});
it("only a recent Google sign-in counts as proof for deleting", async () => {
  const { t } = await signIn(base());
  expect(await freshGoogle(t, 10)).toBe(true);
  expect(await freshGoogle(await openSession(`${randomUUID()}@example.test`, "test", true), 10)).toBe(false);
  expect(await freshGoogle(undefined, 10)).toBe(false);
  await asSystem((q) => q("update checker.sessions set created_at = now() - interval '11 minutes'"));
  expect(await freshGoogle(t, 10)).toBe(false);
});
