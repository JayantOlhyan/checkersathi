import { cookies } from "next/headers";
import { notFound as next404, redirect } from "next/navigation";
import { cache } from "react";
import { ZodError } from "zod";
import { isAdmin } from "./admin";
import { AppError } from "./errors";
import { currentUser } from "./http";
import { pick, type Locale } from "./locale";

export const getUser = cache(currentUser);
export const getLocale = cache(async (): Promise<Locale> => ((await cookies()).get("cs_lang")?.value === "hi" ? "hi" : "en"));
export const getT = async () => pick(await getLocale());
export async function requireUser(next = "/app") {
  const u = await getUser();
  if (!u) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  if (!u.onboarded_at) redirect("/onboarding");
  return u;
}
/** Anyone who is not an admin gets a 404, so the area does not announce itself. */
export async function requireAdmin(next = "/admin") {
  const u = await getUser();
  if (!u) redirect(`/sign-in?next=${encodeURIComponent(next)}`);
  if (!isAdmin(u.email)) next404();
  return u;
}
/** Missing, malformed and someone else's all look the same: a 404. */
export async function or404<T>(p: Promise<T>): Promise<T> {
  try { return await p; } catch (e) {
    if ((e instanceof AppError && e.status === 404) || e instanceof ZodError) next404();
    throw e;
  }
}
