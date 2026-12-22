import { readJson, spaceRoute } from "@/lib/http";
import { reopenAttempt, reopenInput } from "@/lib/service";
export const POST = spaceRoute<{ id: string }>(async ({ req, p, params }) => reopenAttempt(p, params.id, await readJson(req, reopenInput)));
