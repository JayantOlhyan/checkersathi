import { readJson, route } from "@/lib/http";
import { reopenAttempt, reopenInput } from "@/lib/service";
export const POST = route<{ id: string }>(async ({ req, user, params }) => reopenAttempt(user.id, params.id, await readJson(req, reopenInput)));
