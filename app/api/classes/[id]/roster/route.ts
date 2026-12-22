import { z } from "zod";
import { readJson, spaceRoute } from "@/lib/http";
import { importRoster, removeStudent, rosterInput } from "@/lib/service";
type P = { id: string };
export const POST = spaceRoute<P>(async ({ req, p, params }) => importRoster(p, params.id, await readJson(req, rosterInput)));
export const DELETE = spaceRoute<P>(async ({ req, p, params }) =>
  removeStudent(p, params.id, (await readJson(req, z.strictObject({ student_id: z.uuid() }))).student_id));
