import { readJson, route } from "@/lib/http";
import { createExam, examInput } from "@/lib/service";
export const POST = route(async ({ req, user }) => createExam(user.id, await readJson(req, examInput)));
