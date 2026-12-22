import { readJson, spaceRoute } from "@/lib/http";
import { purgeExam, purgeInput } from "@/lib/school";
export const DELETE = spaceRoute<{ id: string }>(async ({ req, p, params }) => purgeExam(p, params.id, await readJson(req, purgeInput)));
