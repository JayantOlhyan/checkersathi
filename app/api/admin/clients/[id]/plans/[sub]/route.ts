import { cancelSub } from "@/lib/admin";
import { route } from "@/lib/http";
export const DELETE = route<{ id: string; sub: string }>(({ user, params }) => cancelSub(user, params.id, params.sub));
