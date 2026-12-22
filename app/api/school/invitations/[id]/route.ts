import { spaceRoute } from "@/lib/http";
import { revokeInvite } from "@/lib/school";
export const DELETE = spaceRoute<{ id: string }>(({ p, params }) => revokeInvite(p, params.id));
