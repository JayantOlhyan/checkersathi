import { readJson, spaceRoute } from "@/lib/http";
import { createExam, examInput } from "@/lib/service";
export const POST = spaceRoute(async ({ req, p }) => createExam(p, await readJson(req, examInput)));
