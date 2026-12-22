import { readJson, spaceRoute } from "@/lib/http";
import { attemptPatch, clearAttempt, patchAttempt } from "@/lib/service";
type P = { id: string };
export const PATCH = spaceRoute<P>(async ({ req, p, params }) => patchAttempt(p, params.id, await readJson(req, attemptPatch)));
export const DELETE = spaceRoute<P>(async ({ p, params }) => clearAttempt(p, params.id));
