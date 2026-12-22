import { AppError } from "@/lib/errors";
import { route } from "@/lib/http";
import { LIMITS, putPage } from "@/lib/service";
export const PUT = route<{ id: string; page: string }>(async ({ req, user, params }) => {
  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.pageBytes) throw new AppError(413, "page_too_large");
  return putPage(user.id, params.id, params.page, new Uint8Array(await req.arrayBuffer()), req.headers.get("x-sha256") ?? "");
});
