import { cookies } from "next/headers";
import { z } from "zod";
import { closeSession } from "@/lib/auth-core";
import { publicRoute, readJson, SESSION } from "@/lib/http";
export const POST = publicRoute(async (req) => {
  const { everywhere } = await readJson(req, z.strictObject({ everywhere: z.boolean().default(false) }));
  const jar = await cookies();
  const t = jar.get(SESSION)?.value;
  if (t) await closeSession(t, everywhere);
  jar.delete(SESSION);
});
