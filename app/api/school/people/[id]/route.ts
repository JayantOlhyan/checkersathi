import { readJson, spaceRoute } from "@/lib/http";
import { changePerson, personInput } from "@/lib/school";
export const PATCH = spaceRoute<{ id: string }>(async ({ req, p, params }) => changePerson(p, params.id, await readJson(req, personInput)));
