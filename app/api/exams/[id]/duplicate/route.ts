import { route } from "@/lib/http";
import { duplicateExam } from "@/lib/service";
export const POST = route<{ id: string }>(async ({ user, params }) => duplicateExam(user.id, params.id));
