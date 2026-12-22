import { readJson, spaceRoute } from "@/lib/http";
import { attemptInput, openAttempt } from "@/lib/service";
export const POST = spaceRoute(async ({ req, p }) => openAttempt(p, await readJson(req, attemptInput)));
