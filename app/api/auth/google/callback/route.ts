import { cookies } from "next/headers";
import { openSession, safePath, userFor } from "@/lib/auth-core";
import { AppError } from "@/lib/errors";
import { emailFor, exchange, FLOW, flowSchema, googleOn } from "@/lib/google";
import { cookieOptions, originOf, publicRoute, SESSION } from "@/lib/http";
export const GET = publicRoute(async (req) => {
  const jar = await cookies();
  const go = (to: string) => new Response(null, { status: 302, headers: { Location: `${originOf(req)}${to}`, "Cache-Control": "no-store" } });
  const saved = jar.get(FLOW)?.value;
  jar.delete({ name: FLOW, path: "/api/auth/google" });
  try {
    const p = new URL(req.url).searchParams;
    const flow = flowSchema.parse(JSON.parse(saved ?? "null"));
    const code = p.get("code");
    if (!googleOn() || !code || p.get("state") !== flow.state) return go("/auth/callback");
    const c = await exchange(code, flow, `${originOf(req)}/api/auth/google/callback`);
    const token = await openSession(await emailFor(c), req.headers.get("user-agent") ?? "", false, c.sub);
    const user = (await userFor(token))!;
    jar.set(SESSION, token, cookieOptions());
    if (user.onboarded_at) jar.set("cs_lang", user.ui_locale, { path: "/", maxAge: 31536000, sameSite: "lax" });
    const next = safePath(flow.next);
    return go(user.onboarded_at || next.startsWith("/admin") ? next : "/onboarding");
  } catch (e) {
    const why = e instanceof AppError ? e.code : "";
    if (!why) console.error("google sign-in failed:", e instanceof Error ? e.name : "unknown");
    return go(why === "google_email" || why === "google_other" ? `/auth/callback?why=${why}` : "/auth/callback");
  }
});
