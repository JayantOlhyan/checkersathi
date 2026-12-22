import { billingInput, saveBilling } from "@/lib/admin";
import { readJson, route } from "@/lib/http";
export const PUT = route(async ({ req, user }) => saveBilling(user, await readJson(req, billingInput)));
