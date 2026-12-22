import { readJson, route } from "@/lib/http";
import { commitPages, manifestInput } from "@/lib/service";
export const PATCH = route<{ id: string }>(async ({ req, user, params }) => commitPages(user.id, params.id, await readJson(req, manifestInput)));
