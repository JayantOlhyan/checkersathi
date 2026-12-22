import { cookies } from "next/headers";
import { z } from "zod";
import { checkCode, openSession, userFor } from "@/lib/auth-core";
import { AppError } from "@/lib/errors";
import { cookieOptions, publicRoute, readJson, SESSION } from "@/lib/http";
const body = z.strictObject({
  email: z.email().max(200).transform((s) => s.toLowerCase()), code: z.string().regex(/^\d{6}$/), terms: z.boolean().default(false),
});
export const POST = publicRoute(async (req) => {
  const b = await readJson(req, body);
  const r = await checkCode(b.email, b.code);
  if (r !== "ok") throw new AppError(r === "code_wrong" ? 422 : 410, r);
  const token = await openSession(b.email, req.headers.get("user-agent") ?? "", b.terms);
  const user = await userFor(token);
  const jar = await cookies();
  jar.set(SESSION, token, cookieOptions());
  if (user!.onboarded_at) jar.set("cs_lang", user!.ui_locale, { path: "/", maxAge: 31536000, sameSite: "lax" });
  return { onboarded: !!user!.onboarded_at };
});
