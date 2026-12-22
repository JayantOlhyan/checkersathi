import { z } from "zod";
import { readJson, route } from "@/lib/http";
import { archiveExam, deleteExam, examPatch, updateExam } from "@/lib/service";
type P = { id: string };
const body = z.union([z.strictObject({ archived: z.boolean() }), examPatch]);
export const PATCH = route<P>(async ({ req, user, params }) => {
  const b = await readJson(req, body);
  return "archived" in b ? archiveExam(user.id, params.id, b.archived) : updateExam(user.id, params.id, b);
});
export const DELETE = route<P>(async ({ req, user, params }) => deleteExam(user.id, params.id, (await readJson(req, z.strictObject({ title: z.string() }))).title));
