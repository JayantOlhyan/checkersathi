import { spaceRoute } from "@/lib/http";
import { leaveSchool } from "@/lib/school";
export const POST = spaceRoute(({ p }) => leaveSchool(p));
