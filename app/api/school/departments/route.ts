import { readJson, spaceRoute } from "@/lib/http";
import { addDepartment, departmentInput } from "@/lib/school";
export const POST = spaceRoute(async ({ req, p }) => addDepartment(p, await readJson(req, departmentInput)));
