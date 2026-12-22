import { readJson, spaceRoute } from "@/lib/http";
import { publishExam, publishInput } from "@/lib/service";
export const POST = spaceRoute<{ id: string }>(async ({ req, p, params }) => publishExam(p, params.id, await readJson(req, publishInput)));
