import { planInput, savePlan } from "@/lib/admin";
import { readJson, route } from "@/lib/http";
export const PUT = route<{ id: string }>(async ({ req, user, params }) => savePlan(user, params.id, await readJson(req, planInput)));
