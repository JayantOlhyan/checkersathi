/** School administration. Everything a member does runs under row level security; only accepting an invitation, which happens before membership exists, does not. */
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { accessOf, can, need, type Access, type Principal, type Role } from "./access";
import { openSpace, schoolsOn } from "./auth-core";
import { asSystem, asUser, type Q } from "./db";
import { AppError, notFound } from "./errors";
import { audit } from "./service";

export const INVITE_DAYS = 7;
const uuid = z.uuid();
const hash = (token: string) => createHash("sha256").update(token).digest("hex");
const inSchool = <T>(p: Principal, fn: (q: Q, may: Access) => Promise<T>) => asUser(p, async (q) => {
  const may = await accessOf(q);
  if (may.kind !== "school") throw notFound();
  return fn(q, may);
});
/** A second request for something already done is harmless; a clash with something else is reported. */
const unique = (e: unknown): never => { if ((e as { code?: string }).code === "23505") throw new AppError(409, "exists"); throw e; };

export type Department = { id: string; name: string; classes: string[] };
const departments = (q: Q) => q<Department>(
  `select d.id, d.name, coalesce(array_agg(k.class_id) filter (where k.class_id is not null), '{}') as classes
     from checker.departments d left join checker.class_departments k on k.department_id = d.id where d.archived_at is null group by d.id order by lower(d.name)`);
export type SchoolClass = { id: string; label: string };
const classes = (q: Q) => q<SchoolClass>("select id, trim(name || ' ' || section) || case when subject <> '' then ', ' || subject else '' end as label from checker.classes order by name, section, subject");

/* ---------- overview ---------- */
export type Progress = { exam_id: string; class_name: string; title: string; subject: string; archived_at: Date | null; pupils: number; approved: number; waiting: number; absent: number; average: number | null };
export const schoolHome = (p: Principal) => inSchool(p, async (q, may) => {
  const lead = can(may, "school.lead", null), principal = can(may, "school.policy", null);
  const all = await classes(q), deps = await departments(q);
  const [heads, progress, log] = [
    (await q<{ department_id: string }>("select department_id from checker.role_grants where user_id = $1 and role = 'hod' and revoked_at is null", [p.id])).map((r) => r.department_id),
    principal ? await q<Progress>("select * from checker.school_progress() order by archived_at nulls first, class_name, title") : [],
    lead ? await q<{ id: string; action: string; detail: Record<string, unknown>; at: Date; by: string | null; about: string | null }>(
      `select e.id::text, e.action, e.detail, e.at, coalesce(nullif(a.name, ''), a.email, e.actor_label) as by, case when b.user_id is distinct from e.actor then coalesce(nullif(b.name, ''), b.email) end as about
         from checker.audit_events e left join checker.school_people() a on a.user_id = e.actor left join checker.school_people() b on b.user_id::text = e.entity_id::text and e.entity = 'user'
        where e.action like 'school.%' order by e.id desc limit 30`) : [],
  ];
  return {
    lead, principal, approval: may.approval, roles: may.roles, progress, log,
    teaches: all.filter((c) => may.teaches.includes(c.id)).map((c) => c.label), heads: deps.filter((d) => heads.includes(d.id)).map((d) => d.name),
  };
});
export const schoolInput = z.strictObject({ name: z.string().trim().min(1).max(100).optional(), approval: z.enum(["teacher", "hod"]).optional() });
export const updateSchool = (p: Principal, i: z.infer<typeof schoolInput>) => inSchool(p, async (q, may) => {
  need(may, "school.lead", null);
  if (i.approval && i.approval !== may.approval) need(may, "school.policy", null);
  await q("update checker.workspaces set name = coalesce($2, name), approval = coalesce($3, approval) where id = $1", [p.ws, i.name ?? null, i.approval ?? null]);
  await audit(q, p, "school.settings", "school", p.ws, i);
  return {};
});

/* ---------- people ---------- */
export type Person = {
  id: string; name: string; email: string; status: "active" | "suspended"; me: boolean; manage: boolean;
  roles: { id: string; role: Role; department: string | null }[]; classes: { id: string; label: string }[];
};
export type Invitation = { id: string; email: string; role: string; scope: string | null; expires_at: Date; expired: boolean };
export const schoolPeople = (p: Principal) => inSchool(p, async (q, may) => {
  need(may, "school.lead", null);
  const cls = await classes(q), deps = await departments(q);
  const grants = await q<{ id: string; user_id: string; role: Role; department: string | null }>(
    "select g.id, g.user_id, g.role, d.name as department from checker.role_grants g left join checker.departments d on d.id = g.department_id where g.revoked_at is null order by g.created_at");
  const teaching = await q<{ user_id: string; class_id: string }>("select user_id, class_id from checker.teaching_assignments where ended_at is null");
  const rows = await q<{ user_id: string; name: string; email: string; status: "active" | "suspended"; manage: boolean }>(
    "select s.*, checker.may_manage($1, s.user_id) as manage from checker.school_people() s order by lower(coalesce(nullif(s.name, ''), s.email))", [p.ws]);
  const invites = await q<Invitation>(
    `select i.id, i.email, i.role, i.expires_at, i.expires_at < now() as expired, coalesce(d.name, trim(c.name || ' ' || c.section)) as scope from checker.invitations i
       left join checker.departments d on d.id = i.department_id left join checker.classes c on c.id = i.class_id
      where i.accepted_at is null and i.revoked_at is null order by i.created_at desc`);
  const [{ seats }] = await q<{ seats: number }>("select seats from checker.workspaces where id = $1", [p.ws]);
  return {
    principal: can(may, "school.policy", null), classes: cls, departments: deps, invites, seats,
    people: rows.map((r): Person => ({
      id: r.user_id, name: r.name, email: r.email, status: r.status, me: r.user_id === p.id, manage: r.manage,
      roles: grants.filter((g) => g.user_id === r.user_id).map(({ id, role, department }) => ({ id, role, department })),
      classes: cls.filter((c) => teaching.some((t) => t.user_id === r.user_id && t.class_id === c.id)),
    })),
  };
});

const giveable = z.enum(["principal", "admin", "hod"]);
export const personInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("suspend") }), z.strictObject({ action: z.literal("restore") }), z.strictObject({ action: z.literal("remove") }),
  z.strictObject({ action: z.literal("give"), role: giveable, department_id: uuid.nullable().default(null) }),
  z.strictObject({ action: z.literal("take"), grant_id: uuid }),
  z.strictObject({ action: z.literal("assign"), class_id: uuid }), z.strictObject({ action: z.literal("unassign"), class_id: uuid }),
]);
/** Leaving or being removed ends every role and class, so coming back later starts from nothing. */
async function endAll(q: Q, p: Principal, target: string) {
  await q("update checker.teaching_assignments set ended_at = now(), ended_by = $3 where workspace_id = $1 and user_id = $2 and ended_at is null", [p.ws, target, p.id]);
  await q("update checker.role_grants set revoked_at = now(), revoked_by = $3 where workspace_id = $1 and user_id = $2 and revoked_at is null", [p.ws, target, p.id]);
}
export const changePerson = (p: Principal, target: string, i: z.infer<typeof personInput>) => inSchool(p, async (q, may) => {
  need(may, "school.lead", null);
  const [m] = await q<{ status: string; manage: boolean }>("select status, checker.may_manage($1, $2) as manage from checker.memberships where workspace_id = $1 and user_id = $2 and status <> 'left'", [p.ws, uuid.parse(target)]);
  if (!m) throw notFound();
  const self = target === p.id, no = () => new AppError(403, "not_allowed");
  if (i.action === "suspend" || i.action === "restore" || i.action === "remove") {
    if (!m.manage) throw no();
    if (i.action === "remove") await endAll(q, p, target);
    await q("update checker.memberships set status = $3, changed_at = now() where workspace_id = $1 and user_id = $2", [p.ws, target, { suspend: "suspended", restore: "active", remove: "left" }[i.action]]);
    await audit(q, p, `school.member_${i.action}`, "user", target);
  } else if (i.action === "give") {
    need(may, "role.give", { role: i.role, self });
    if ((i.role === "hod") !== !!i.department_id) throw new AppError(422, "invalid");
    if (i.department_id && !(await q("select 1 from checker.departments where id = $1 and archived_at is null", [i.department_id])).length) throw notFound();
    await q("insert into checker.role_grants (workspace_id, user_id, role, department_id, granted_by) values ($1,$2,$3,$4,$5)", [p.ws, target, i.role, i.department_id, p.id]).catch(unique);
    await audit(q, p, "school.role_give", "user", target, { role: i.role, department: i.department_id });
  } else if (i.action === "take") {
    const [g] = await q<{ role: Role }>("select role from checker.role_grants where id = $1 and user_id = $2 and revoked_at is null", [i.grant_id, target]);
    if (!g) throw notFound();
    // Anyone may give up their own role. Taking someone else's needs the right to have given it.
    if (!self) need(may, "role.give", { role: g.role, self });
    await q("update checker.role_grants set revoked_at = now(), revoked_by = $2 where id = $1", [i.grant_id, p.id]);
    await audit(q, p, "school.role_take", "user", target, { role: g.role });
  } else {
    if (!(await q("select 1 from checker.classes where id = $1", [i.class_id])).length) throw notFound();
    if (i.action === "assign") {
      need(may, "role.give", { role: "teacher", self });
      await q("insert into checker.teaching_assignments (workspace_id, user_id, class_id, assigned_by) values ($1,$2,$3,$4)", [p.ws, target, i.class_id, p.id]).catch(unique);
    } else await q("update checker.teaching_assignments set ended_at = now(), ended_by = $3 where user_id = $1 and class_id = $2 and ended_at is null", [target, i.class_id, p.id]);
    await audit(q, p, `school.class_${i.action}`, "user", target, { class: i.class_id });
  }
  return {};
});
export const leaveSchool = (p: Principal) => inSchool(p, async (q) => {
  await endAll(q, p, p.id);
  // Written first: once the membership ends, this person can no longer write to the school.
  await audit(q, p, "school.member_leave", "user", p.id);
  await q("update checker.memberships set status = 'left', changed_at = now() where workspace_id = $1 and user_id = $2", [p.ws, p.id]);
  return {};
});

/* ---------- invitations ---------- */
export const inviteInput = z.strictObject({
  email: z.email().max(200).transform((s) => s.toLowerCase()), role: z.enum(["principal", "admin", "hod", "teacher"]),
  department_id: uuid.nullable().default(null), class_id: uuid.nullable().default(null),
});
/** Returns the secret once. The school passes the link on itself; nothing is emailed. */
export const invite = (p: Principal, i: z.infer<typeof inviteInput>) => inSchool(p, async (q, may) => {
  need(may, "role.give", { role: i.role, self: false });
  if ((i.role === "hod") !== !!i.department_id || (i.class_id && i.role !== "teacher")) throw new AppError(422, "invalid");
  if (i.department_id && !(await q("select 1 from checker.departments where id = $1 and archived_at is null", [i.department_id])).length) throw notFound();
  if (i.class_id && !(await q("select 1 from checker.classes where id = $1", [i.class_id])).length) throw notFound();
  const token = randomBytes(32).toString("base64url");
  const [r] = await q<{ id: string }>(
    `insert into checker.invitations (workspace_id, email, role, department_id, class_id, token_hash, invited_by, expires_at)
     values ($1,$2,$3,$4,$5,$6,$7, now() + make_interval(days => $8)) returning id`, [p.ws, i.email, i.role, i.department_id, i.class_id, hash(token), p.id, INVITE_DAYS]);
  await audit(q, p, "school.invite", "invitation", r.id, { role: i.role });
  return { id: r.id, token, days: INVITE_DAYS };
});
export const revokeInvite = (p: Principal, id: string) => inSchool(p, async (q, may) => {
  need(may, "school.lead", null);
  const [i] = await q<{ role: Role | "teacher" }>("select role from checker.invitations where id = $1 and accepted_at is null and revoked_at is null", [uuid.parse(id)]);
  if (!i) throw notFound();
  need(may, "role.give", { role: i.role, self: false });
  await q("update checker.invitations set revoked_at = now() where id = $1", [id]);
  await audit(q, p, "school.invite_cancel", "invitation", id);
  return {};
});
export const acceptInput = z.strictObject({ token: z.string().min(20).max(100), /** Only say which school this is, and change nothing. */ look: z.boolean().default(false) });
/** The inviter must still hold the right to give this role at the moment it is accepted. */
export async function acceptInvite(user: { id: string; email: string }, session: string, i: z.input<typeof acceptInput>) {
  if (!schoolsOn()) throw notFound();
  const joined = await asSystem(async (q) => {
    const gone = () => new AppError(410, "invite_invalid");
    const [found] = await q<{ workspace_id: string }>("select workspace_id from checker.invitations where token_hash = $1", [hash(i.token)]);
    if (!found) throw gone();
    // The workspace row is the queue for seats, so two people cannot both take the last one.
    const [w] = await q<{ name: string; seats: number }>("select name, seats from checker.workspaces where id = $1 and kind = 'school' and suspended_at is null for update", [found.workspace_id]);
    const [v] = await q<{ id: string; email: string; role: Role | "teacher"; department_id: string | null; class_id: string | null; invited_by: string | null; ok: boolean }>(
      `select i.id, i.email, i.role, i.department_id, i.class_id, i.invited_by,
          i.accepted_at is null and i.revoked_at is null and i.expires_at > now() and coalesce(checker.may_grant_as(i.invited_by, i.workspace_id, i.role), false)
            and (i.department_id is null or exists (select 1 from checker.departments d where d.id = i.department_id and d.archived_at is null)) as ok
         from checker.invitations i where i.token_hash = $1 for update of i`, [hash(i.token)]);
    if (!w || !v?.ok || v.invited_by === user.id) throw gone();
    if (v.email !== user.email.toLowerCase()) throw new AppError(403, "invite_email");
    if (i.look) return { id: null, name: w.name, role: v.role };
    const [m] = await q<{ status: string }>("select status from checker.memberships where workspace_id = $1 and user_id = $2 for update", [found.workspace_id, user.id]);
    if (m?.status === "suspended") throw new AppError(403, "suspended");
    if (m?.status !== "active") {
      const [{ n }] = await q<{ n: number }>("select count(*)::int as n from checker.memberships where workspace_id = $1 and status <> 'left'", [found.workspace_id]);
      if (n >= w.seats) throw new AppError(409, "no_seats");
      await q(`insert into checker.memberships (workspace_id, user_id, role) values ($1,$2,'teacher') on conflict (workspace_id, user_id) do update set status = 'active', changed_at = now()`, [found.workspace_id, user.id]);
    }
    if (v.role === "teacher") {
      if (v.class_id) await q("insert into checker.teaching_assignments (workspace_id, user_id, class_id, assigned_by) values ($1,$2,$3,$4) on conflict do nothing", [found.workspace_id, user.id, v.class_id, v.invited_by]);
    } else await q("insert into checker.role_grants (workspace_id, user_id, role, department_id, granted_by) values ($1,$2,$3,$4,$5) on conflict do nothing", [found.workspace_id, user.id, v.role, v.department_id, v.invited_by]);
    await q("update checker.invitations set accepted_at = now(), accepted_by = $2 where id = $1", [v.id, user.id]);
    await audit(q, { id: user.id, ws: found.workspace_id }, "school.member_join", "user", user.id, { role: v.role, invitation: v.id });
    return { id: found.workspace_id, name: w.name, role: v.role };
  });
  if (joined.id) await openSpace(session, user.id, joined.id);
  return { name: joined.name, role: joined.role };
}

/* ---------- departments ---------- */
export const schoolDepartments = (p: Principal) => inSchool(p, async (q, may) => {
  need(may, "school.lead", null);
  return { departments: await departments(q), classes: await classes(q) };
});
const depName = z.string().trim().min(1).max(60);
export const departmentInput = z.strictObject({ name: depName });
export const addDepartment = (p: Principal, i: z.infer<typeof departmentInput>) => inSchool(p, async (q, may) => {
  need(may, "school.lead", null);
  const [d] = await q<{ id: string }>("insert into checker.departments (workspace_id, name) values ($1,$2) returning id", [p.ws, i.name]).catch(unique);
  await audit(q, p, "school.department_add", "department", d.id, { name: i.name });
  return d;
});
export const departmentPatch = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("rename"), name: depName }), z.strictObject({ action: z.literal("close") }),
  z.strictObject({ action: z.enum(["link", "unlink"]), class_id: uuid }),
]);
export const changeDepartment = (p: Principal, id: string, i: z.infer<typeof departmentPatch>) => inSchool(p, async (q, may) => {
  need(may, "school.lead", null);
  if (!(await q("select 1 from checker.departments where id = $1 and archived_at is null", [uuid.parse(id)])).length) throw notFound();
  if (i.action === "rename") await q("update checker.departments set name = $2 where id = $1", [id, i.name]).catch(unique);
  else if (i.action === "close") await q("update checker.departments set archived_at = now() where id = $1", [id]);
  else {
    if (!(await q("select 1 from checker.classes where id = $1", [i.class_id])).length) throw notFound();
    if (i.action === "unlink") await q("delete from checker.class_departments where department_id = $1 and class_id = $2", [id, i.class_id]);
    else {
      if ((await q<{ mine: boolean }>("select checker.heads_department($1, $2) as mine", [p.ws, id]))[0].mine) throw new AppError(403, "not_allowed");
      await q("insert into checker.class_departments (workspace_id, class_id, department_id) values ($1,$2,$3) on conflict do nothing", [p.ws, i.class_id, id]);
    }
  }
  await audit(q, p, `school.department_${i.action}`, "department", id, i);
  return {};
});

/* ---------- erasing records ---------- */
export const purgeInput = z.strictObject({ title: z.string().max(200), reason: z.string().trim().min(3).max(300) });
export const purgeExam = (p: Principal, id: string, i: z.infer<typeof purgeInput>) => inSchool(p, async (q) => {
  const [{ r }] = await q<{ r: string }>("select checker.purge_exam($1, $2, $3) as r", [uuid.parse(id), i.title.trim(), i.reason]);
  if (r === "not_found") throw notFound();
  if (r !== "ok") throw new AppError(r === "too_soon" ? 409 : 422, r);
  return {};
});

/* ---------- the operator's command line, scripts/school.ts ---------- */
const op = (q: Q, action: string, detail: unknown) => q("insert into checker.admin_events (actor_email, action, detail) values ('command line', $1, $2)", [action, JSON.stringify(detail)]);
/** The first principal must already have signed in once, which proves the address is theirs. */
export const createSchool = (name: string, principal: string, seats: number) => asSystem(async (q) => {
  const [u] = await q<{ id: string }>("select id from checker.users where email = $1", [principal.toLowerCase()]);
  if (!u) throw new AppError(404, "no_account");
  const [w] = await q<{ id: string }>("insert into checker.workspaces (name, kind, seats) values ($1, 'school', $2) returning id", [name.trim(), seats]);
  await q("insert into checker.memberships (workspace_id, user_id, role) values ($1,$2,'teacher')", [w.id, u.id]);
  await q("insert into checker.role_grants (workspace_id, user_id, role) values ($1,$2,'principal')", [w.id, u.id]);
  await op(q, "school.create", { school: w.id, name: name.trim(), seats });
  return w;
});
export const setSchool = (id: string, c: { suspended?: boolean; seats?: number }) => asSystem(async (q) => {
  const [w] = await q("update checker.workspaces set suspended_at = case when $2::boolean is null then suspended_at when $2 then coalesce(suspended_at, now()) end, seats = coalesce($3, seats) where id = $1 and kind = 'school' returning id",
    [uuid.parse(id), c.suspended ?? null, c.seats ?? null]);
  if (!w) throw notFound();
  await op(q, "school.change", { school: id, ...c });
});
export const listSchools = () => asSystem((q) => q<{ id: string; name: string; seats: number; members: number; suspended: boolean }>(
  `select w.id, w.name, w.seats, w.suspended_at is not null as suspended, (select count(*)::int from checker.memberships m where m.workspace_id = w.id and m.status <> 'left') as members
     from checker.workspaces w where w.kind = 'school' order by w.name`));
