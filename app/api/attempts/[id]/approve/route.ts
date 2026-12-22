import { readJson, spaceRoute } from "@/lib/http";
import { approveAttempt, approveInput } from "@/lib/service";
export const POST = spaceRoute<{ id: string }>(async ({ req, p, params }) => approveAttempt(p, params.id, await readJson(req, approveInput)));
