import { readJson, spaceRoute } from "@/lib/http";
import { invite, inviteInput } from "@/lib/school";
export const POST = spaceRoute(async ({ req, p }) => invite(p, await readJson(req, inviteInput)));
