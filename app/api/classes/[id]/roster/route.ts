import { z } from "zod";
import { readJson, route } from "@/lib/http";
import { importRoster, removeStudent, rosterInput } from "@/lib/service";
type P = { id: string };
export const POST = route<P>(async ({ req, user, params }) => importRoster(user.id, params.id, await readJson(req, rosterInput)));
export const DELETE = route<P>(async ({ req, user, params }) =>
  removeStudent(user.id, params.id, (await readJson(req, z.strictObject({ student_id: z.uuid() }))).student_id));
