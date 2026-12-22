import { readJson, spaceRoute } from "@/lib/http";
import { classInput, createClass } from "@/lib/service";
export const POST = spaceRoute(async ({ req, p }) => createClass(p, await readJson(req, classInput)));
