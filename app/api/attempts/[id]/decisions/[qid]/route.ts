import { readJson, route } from "@/lib/http";
import { decisionInput, saveDecision } from "@/lib/service";
export const PATCH = route<{ id: string; qid: string }>(async ({ req, user, params }) => saveDecision(user.id, params.id, params.qid, await readJson(req, decisionInput)));
