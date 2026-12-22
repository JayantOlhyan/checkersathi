import { cookies } from "next/headers";
import { readJson, route, SESSION } from "@/lib/http";
import { acceptInput, acceptInvite } from "@/lib/school";
export const POST = route(async ({ req, user }) => acceptInvite(user, (await cookies()).get(SESSION)!.value, await readJson(req, acceptInput)));
