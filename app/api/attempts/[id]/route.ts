import { readJson, route } from "@/lib/http";
import { attemptPatch, clearAttempt, patchAttempt } from "@/lib/service";
type P = { id: string };
export const PATCH = route<P>(async ({ req, user, params }) => patchAttempt(user.id, params.id, await readJson(req, attemptPatch)));
export const DELETE = route<P>(async ({ user, params }) => clearAttempt(user.id, params.id));
