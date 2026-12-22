import { readJson, route } from "@/lib/http";
import { attemptInput, openAttempt } from "@/lib/service";
export const POST = route(async ({ req, user }) => openAttempt(user.id, await readJson(req, attemptInput)));
