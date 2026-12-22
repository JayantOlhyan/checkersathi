import { cookies } from "next/headers";
import { z } from "zod";
import { openSpace } from "@/lib/auth-core";
import { readJson, route, SESSION } from "@/lib/http";
/** Opens another workspace in this session. */
export const POST = route(async ({ req, user }) => openSpace((await cookies()).get(SESSION)!.value, user.id, (await readJson(req, z.strictObject({ id: z.uuid() }))).id));
