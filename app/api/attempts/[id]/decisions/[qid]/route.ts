import { readJson, spaceRoute } from "@/lib/http";
import { decisionInput, saveDecision } from "@/lib/service";
export const PATCH = spaceRoute<{ id: string; qid: string }>(async ({ req, p, params }) => saveDecision(p, params.id, params.qid, await readJson(req, decisionInput)));
