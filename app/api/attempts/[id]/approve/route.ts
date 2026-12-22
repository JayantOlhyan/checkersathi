import { readJson, route } from "@/lib/http";
import { approveAttempt, approveInput } from "@/lib/service";
export const POST = route<{ id: string }>(async ({ req, user, params }) => approveAttempt(user.id, params.id, await readJson(req, approveInput)));
