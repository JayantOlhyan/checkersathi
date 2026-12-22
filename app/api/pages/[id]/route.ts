import { spaceRoute } from "@/lib/http";
import { pageBytes } from "@/lib/service";
/** Private to the signed-in owner. Never stored by shared or service-worker caches. */
export const GET = spaceRoute<{ id: string }>(async ({ p, params }) => new Response(await pageBytes(p, params.id) as BodyInit, {
  headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "Cross-Origin-Resource-Policy": "same-origin" },
}));
