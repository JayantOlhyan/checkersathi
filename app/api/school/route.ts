import { readJson, spaceRoute } from "@/lib/http";
import { schoolInput, updateSchool } from "@/lib/school";
export const PATCH = spaceRoute(async ({ req, p }) => updateSchool(p, await readJson(req, schoolInput)));
