import { z } from "zod";
import { readJson, spaceRoute } from "@/lib/http";
import { archiveExam, deleteExam, examPatch, updateExam } from "@/lib/service";
type P = { id: string };
const body = z.union([z.strictObject({ archived: z.boolean() }), examPatch]);
export const PATCH = spaceRoute<P>(async ({ req, p, params }) => {
  const b = await readJson(req, body);
  return "archived" in b ? archiveExam(p, params.id, b.archived) : updateExam(p, params.id, b);
});
export const DELETE = spaceRoute<P>(async ({ req, p, params }) => deleteExam(p, params.id, (await readJson(req, z.strictObject({ title: z.string() }))).title));
