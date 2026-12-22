import { cookies, headers } from "next/headers";
import { z, ZodError } from "zod";
import { userFor, type User } from "./auth-core";
import type { Principal } from "./access";
import { AppError } from "./errors";

export const SESSION = "cs_session";
export const cookieOptions = () => ({
  httpOnly: true, sameSite: "lax" as const, path: "/",
  secure: process.env.NODE_ENV === "production" && process.env.LOCAL_SIGNIN !== "1",
  maxAge: 30 * 86400,
});
export const currentUser = async () => userFor((await cookies()).get(SESSION)?.value);
export const clientIp = async () => {
  const h = await headers();
  return h.get("x-nf-client-connection-ip") ?? h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
};

/** The address the browser used, seen through the host's proxy. */
export const originOf = (req: Request) => {
  const u = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? u.protocol.slice(0, -1);
  return `${proto}://${req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? u.host}`;
};

type Ctx<P> = { req: Request; user: User; params: P };
type RouteArg<P> = { params: Promise<P> };

function fail(e: unknown) {
  if (e instanceof AppError) {
    const h: Record<string, string> = e.data.retry_after ? { "Retry-After": String(e.data.retry_after) } : {};
    return Response.json({ error: e.code, ...e.data }, { status: e.status, headers: h });
  }
  if (e instanceof ZodError)
    return Response.json({ error: "invalid", fields: e.issues.map((i) => ({ path: i.path.join("."), message: i.message })) }, { status: 422 });
  // Content-free on purpose: never log request bodies, names or marks.
  console.error("request failed:", e instanceof Error ? `${e.name} ${(e as { code?: string }).code ?? ""}` : "unknown", process.env.NODE_ENV === "production" ? "" : e);
  return Response.json({ error: "server" }, { status: 500 });
}
/** Browsers always send Origin on cross-site writes. A mismatch is refused. */
function sameOrigin(req: Request) {
  if (req.method === "GET") return;
  const origin = req.headers.get("origin");
  if (!origin) return;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!URL.canParse(origin) || new URL(origin).host !== host) throw new AppError(403, "wrong_origin");
}
export async function readJson<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  const text = await req.text();
  if (text.length > 1_000_000) throw new AppError(413, "too_large");
  let data: unknown;
  try { data = JSON.parse(text || "{}"); } catch { throw new AppError(400, "bad_json"); }
  return schema.parse(data);
}
const reply = (out: unknown) => (out instanceof Response ? out : Response.json(out ?? {}, { headers: { "Cache-Control": "no-store" } }));

export function publicRoute(fn: (req: Request) => Promise<unknown>) {
  return async (req: Request) => {
    try { sameOrigin(req); return reply(await fn(req)); } catch (e) { return fail(e); }
  };
}
export function route<P extends Record<string, string> = Record<string, never>>(fn: (c: Ctx<P>) => Promise<unknown>) {
  return async (req: Request, arg: RouteArg<P>) => {
    try {
      sameOrigin(req);
      const user = await currentUser();
      if (!user) throw new AppError(401, "signed_out");
      return reply(await fn({ req, user, params: await arg.params }));
    } catch (e) { return fail(e); }
  };
}
/**
 * For anything inside a workspace. The browser says which workspace the page was opened in, and that is only ever compared
 * with the session's own: a tab left open after switching schools gets 409 and writes nothing.
 */
export function spaceRoute<P extends Record<string, string> = Record<string, never>>(fn: (c: Ctx<P> & { p: Principal }) => Promise<unknown>) {
  return route<P>((c) => {
    const open = c.user.space?.id;
    if (!open) throw new AppError(403, "no_workspace");
    if (c.req.method !== "GET" && c.req.headers.get("x-workspace") !== open) throw new AppError(409, "wrong_workspace");
    return fn({ ...c, p: { id: c.user.id, ws: open } });
  });
}
