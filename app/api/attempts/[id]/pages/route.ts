import { readJson, spaceRoute } from "@/lib/http";
import { commitPages, manifestInput } from "@/lib/service";
export const PATCH = spaceRoute<{ id: string }>(async ({ req, p, params }) => commitPages(p, params.id, await readJson(req, manifestInput)));
