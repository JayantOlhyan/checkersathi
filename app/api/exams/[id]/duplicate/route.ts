import { spaceRoute } from "@/lib/http";
import { duplicateExam } from "@/lib/service";
export const POST = spaceRoute<{ id: string }>(async ({ p, params }) => duplicateExam(p, params.id));
