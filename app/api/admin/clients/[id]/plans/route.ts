import { grant, grantInput } from "@/lib/admin";
import { readJson, route } from "@/lib/http";
export const POST = route<{ id: string }>(async ({ req, user, params }) => grant(user, params.id, await readJson(req, grantInput)));
