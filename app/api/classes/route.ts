import { readJson, route } from "@/lib/http";
import { classInput, createClass } from "@/lib/service";
export const POST = route(async ({ req, user }) => createClass(user.id, await readJson(req, classInput)));
