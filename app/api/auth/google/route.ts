import { cookies } from "next/headers";
import { safePath } from "@/lib/auth-core";
import { AppError } from "@/lib/errors";
import { authUrl, FLOW, googleOn, newFlow } from "@/lib/google";
import { cookieOptions, originOf, publicRoute } from "@/lib/http";
export const GET = publicRoute(async (req) => {
  if (!googleOn()) throw new AppError(404, "not_found");
  const flow = newFlow(safePath(new URL(req.url).searchParams.get("next")));
  (await cookies()).set(FLOW, JSON.stringify(flow), { ...cookieOptions(), path: "/api/auth/google", maxAge: 600 });
  return new Response(null, { status: 302, headers: { Location: authUrl(flow, `${originOf(req)}/api/auth/google/callback`), "Cache-Control": "no-store" } });
});
