import { z } from "zod";
import { requestCode } from "@/lib/auth-core";
import { clientIp, publicRoute, readJson } from "@/lib/http";
const body = z.strictObject({ email: z.email().max(200).transform((s) => s.toLowerCase()) });
export const POST = publicRoute(async (req) => requestCode((await readJson(req, body)).email, await clientIp()));
