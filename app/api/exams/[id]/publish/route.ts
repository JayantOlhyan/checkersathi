import { readJson, route } from "@/lib/http";
import { publishExam, publishInput } from "@/lib/service";
export const POST = route<{ id: string }>(async ({ req, user, params }) => publishExam(user.id, params.id, await readJson(req, publishInput)));
