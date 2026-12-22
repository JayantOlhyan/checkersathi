import { route } from "@/lib/http";
import { exportAccount } from "@/lib/service";
export const GET = route(async ({ user }) => new Response(JSON.stringify({ account: { email: user.email, name: user.name }, ...(await exportAccount(user.id)) }, null, 2), {
  headers: { "Content-Type": "application/json", "Content-Disposition": 'attachment; filename="checkersathi-data.json"', "Cache-Control": "no-store" },
}));
