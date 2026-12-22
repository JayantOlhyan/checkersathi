import type { Q } from "./db";
import { AppError } from "./errors";

/** A signed-in person inside one workspace. Built from the session, never from anything the browser sends. */
export type Principal = { id: string; ws: string };
export type Role = "principal" | "admin" | "hod" | "moderator";
export type Access = { kind: "private" | "school"; approval: "teacher" | "hod"; roles: Role[]; teaches: string[]; heads: string[] };

type OnClass = { class_id: string };
type OnPaper = OnClass & { /** They entered marks on this paper. */ marked: boolean };
type Resource = {
  "class.create": null; "class.see": OnClass; "roster.edit": OnClass;
  "exam.read": OnClass; "exam.edit": OnClass;
  "paper.read": OnClass; "paper.mark": OnClass; "paper.approve": OnPaper;
  "school.lead": null; "school.policy": null; "school.progress": null;
  "role.give": { role: Role | "teacher"; self: boolean };
};
export type Action = keyof Resource;

/**
 * One place that says who may do what. Row level security in 004_schools.sql enforces the same rules in the database:
 * tests/school.test.ts compares the two for every role. Change both together.
 */
export function can<A extends Action>(a: Access, action: A, on: Resource[A]): boolean {
  const c = (on as OnClass | null)?.class_id ?? "";
  const priv = a.kind === "private", teaches = !priv && a.teaches.includes(c), heads = !priv && a.heads.includes(c);
  const principal = !priv && a.roles.includes("principal"), leads = principal || (!priv && a.roles.includes("admin"));
  switch (action as Action) {
    case "class.create": return priv || leads;
    case "class.see": return priv || teaches || heads || leads;
    case "roster.edit": return priv || teaches || leads;
    case "exam.read": case "paper.read": return priv || teaches || heads;
    case "exam.edit": case "paper.mark": return priv || teaches;
    case "paper.approve": return priv || (a.approval === "teacher" ? teaches : heads && !(on as OnPaper).marked);
    case "school.lead": return leads;
    case "school.policy": case "school.progress": return principal;
    case "role.give": { const r = on as Resource["role.give"]; return !r.self && (principal || (leads && r.role === "teacher")); }
  }
}
export function need<A extends Action>(a: Access, action: A, on: Resource[A]) {
  if (!can(a, action, on)) throw new AppError(403, action === "paper.approve" && a.approval === "hod" ? ((on as OnPaper).marked && a.heads.includes((on as OnPaper).class_id) ? "own_marks" : "needs_hod") : "not_allowed");
}
/** Read fresh in every transaction, so taking a role away works on the very next request. */
export async function accessOf(q: Q): Promise<Access> {
  const [r] = await q<{ a: Access | null }>("select checker.my_access() as a");
  if (!r?.a) throw new AppError(403, "no_workspace");
  return r.a;
}
