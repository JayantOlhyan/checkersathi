import { cookies } from "next/headers";
import { z } from "zod";
import { checkCode, freshGoogle, TERMS_VERSION } from "@/lib/auth-core";
import { asSystem } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { REAUTH_MINUTES } from "@/lib/google";
import { readJson, route, SESSION } from "@/lib/http";
import { deleteAccount } from "@/lib/service";

const patch = z.strictObject({
  name: z.string().trim().max(80).optional(),
  ui_locale: z.enum(["en", "hi"]).optional(),
  feedback_locale: z.enum(["en", "hi"]).optional(),
  onboarding: z.strictObject({ step: z.number().int().min(0).max(3), increment: z.union([z.literal(1), z.literal(2), z.literal(4)]).optional() }).optional(),
  accept_terms: z.literal(true).optional(),
  finish: z.literal(true).optional(),
});
export const PATCH = route(async ({ req, user }) => {
  const p = await readJson(req, patch);
  await asSystem((q) => q(
    `update checker.users set name = coalesce($2, name), ui_locale = coalesce($3, ui_locale), feedback_locale = coalesce($4, feedback_locale),
       onboarding = onboarding || coalesce($5::jsonb, '{}'),
       terms_version = case when $6::boolean then $7 else terms_version end, terms_at = case when $6::boolean then now() else terms_at end,
       onboarded_at = case when $8::boolean and (terms_version is not null or $6::boolean) then coalesce(onboarded_at, now()) else onboarded_at end
     where id = $1`,
    [user.id, p.name ?? null, p.ui_locale ?? null, p.feedback_locale ?? null, p.onboarding ? JSON.stringify(p.onboarding) : null, !!p.accept_terms, TERMS_VERSION, !!p.finish]));
  if (p.ui_locale) (await cookies()).set("cs_lang", p.ui_locale, { path: "/", maxAge: 31536000, sameSite: "lax" });
});
/** Deleting needs a fresh code or a fresh Google sign-in, not just an open session. */
export const DELETE = route(async ({ req, user }) => {
  const { code } = await readJson(req, z.strictObject({ code: z.string().regex(/^\d{6}$/).optional() }));
  if (code) {
    const r = await checkCode(user.email, code);
    if (r !== "ok") throw new AppError(422, r);
  } else if (!(await freshGoogle((await cookies()).get(SESSION)?.value, REAUTH_MINUTES))) throw new AppError(403, "confirm_again");
  await deleteAccount(user.id);
  (await cookies()).delete(SESSION);
});
