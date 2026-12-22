import { AppError } from "@/lib/errors";
import { spaceRoute } from "@/lib/http";
import { LIMITS, putPage } from "@/lib/service";
export const PUT = spaceRoute<{ id: string; page: string }>(async ({ req, p, params }) => {
  if (Number(req.headers.get("content-length") ?? 0) > LIMITS.pageBytes) throw new AppError(413, "page_too_large");
  return putPage(p, params.id, params.page, new Uint8Array(await req.arrayBuffer()), req.headers.get("x-sha256") ?? "");
});
