import { readJson, spaceRoute } from "@/lib/http";
import { changeDepartment, departmentPatch } from "@/lib/school";
export const PATCH = spaceRoute<{ id: string }>(async ({ req, p, params }) => changeDepartment(p, params.id, await readJson(req, departmentPatch)));
