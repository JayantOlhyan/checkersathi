/**
 * Admin and subscriptions. Admins see accounts, paper counts and payments. By design nothing here
 * selects a class, a pupil, a photo or a mark: keep it that way when adding queries.
 */
import { z } from "zod";
import { localCodes, type User } from "./auth-core";
import { asSystem, asUser, type Q } from "./db";
import { AppError, notFound } from "./errors";

/** Admin logins come from the server's settings, so no one can promote themselves from inside the app. */
export function isAdmin(email: string) {
  const list = (process.env.ADMIN_EMAILS ?? "").toLowerCase().split(/[\s,;]+/).filter(Boolean);
  if (!list.length && localCodes()) list.push("admin@checkersathi.test");
  return list.includes(email.toLowerCase());
}
type Actor = Pick<User, "id" | "email">;
/** Every admin function goes through here, so a route that forgets the check is still refused. */
async function asAdmin<T>(a: Actor, fn: (q: Q) => Promise<T>) {
  if (!isAdmin(a.email)) throw notFound();
  return asSystem(fn);
}
const log = (q: Q, a: Actor, action: string, target: string | null, detail: unknown) =>
  q("insert into checker.admin_events (actor, actor_email, action, target, detail) values ($1,$2,$3,$4,$5)", [a.id, a.email, action, target, JSON.stringify(detail)]);

export type Plan = { id: string; name_en: string; name_hi: string; days: number; price_paise: number | null; active: boolean };
export type Billing = { charging_since: Date | null; trial_days: number; how_to_pay: string };
const PLANS = "select id, name_en, name_hi, days, price_paise, active from checker.plans order by position, days";
const BILLING = "select charging_since, trial_days, how_to_pay from checker.billing";

/* ---------- what a teacher sees ---------- */
export type Sub = { id: string; plan_id: string | null; days: number; paid_paise: number; starts_at: Date; ends_at: Date; created_at: Date; cancelled_at: Date | null };
export async function myPlan(user: string) {
  const subs = await asUser({ id: user, ws: null }, (q) => q<Sub>("select id, plan_id, days, paid_paise, starts_at, ends_at, created_at, cancelled_at from checker.subscriptions order by created_at desc"));
  return asSystem(async (q) => {
    const [b] = await q<Billing>(BILLING);
    const [u] = await q<{ until: Date | null; trial: Date | null }>("select checker.access_until($1) as until, checker.trial_until($1) as trial", [user]);
    const plans = await q<Plan>(PLANS);
    const state = !b.charging_since ? "free" : u.until! <= new Date() ? "ended" : +u.until! === +u.trial! ? "trial" : "paid";
    return { state: state as "free" | "trial" | "paid" | "ended", until: u.until, how_to_pay: b.how_to_pay, subs, names: plans, plans: plans.filter((p) => p.active && p.price_paise !== null) };
  });
}
export type MyPlan = Awaited<ReturnType<typeof myPlan>>;

/* ---------- admin ---------- */
export type Client = {
  id: string; email: string; name: string; created_at: Date; last_sign_in: Date | null;
  exams: number; papers: number; /** Schools they belong to. Papers there are shared, so they are not counted for any one member. */ schools: number; until: Date | null; paid_until: Date | null;
};
const CLIENT = `select u.id, u.email, u.name, u.created_at,
    (select max(s.created_at) from checker.sessions s where s.user_id = u.id) as last_sign_in,
    (select count(*)::int from checker.exams e join checker.memberships m on m.workspace_id = e.workspace_id join checker.workspaces w on w.id = m.workspace_id and w.kind = 'private' where m.user_id = u.id) as exams,
    (select count(*)::int from checker.attempts a join checker.memberships m on m.workspace_id = a.workspace_id join checker.workspaces w on w.id = m.workspace_id and w.kind = 'private' where m.user_id = u.id and a.status not in ('absent','exempt')) as papers,
    (select count(*)::int from checker.memberships m join checker.workspaces w on w.id = m.workspace_id where m.user_id = u.id and w.kind = 'school' and m.status = 'active') as schools,
    checker.access_until(u.id) as until,
    (select max(s.ends_at) from checker.subscriptions s where s.user_id = u.id and s.cancelled_at is null) as paid_until
  from checker.users u`;
export const PAGE = 50;
export const clientQuery = z.object({
  q: z.string().trim().max(100).catch(""), show: z.enum(["all", "paying", "ended"]).catch("all"), page: z.coerce.number().int().min(1).max(10000).catch(1),
});
export const adminOverview = (a: Actor, f: z.infer<typeof clientQuery>) => asAdmin(a, async (q) => {
  const [totals] = await q<{ accounts: number; paying: number; papers: number; paid_30: number }>(
    `select (select count(*)::int from checker.users) as accounts,
       (select count(distinct user_id)::int from checker.subscriptions where cancelled_at is null and user_id is not null and now() between starts_at and ends_at) as paying,
       (select count(*)::int from checker.attempts where status not in ('absent','exempt')) as papers,
       (select coalesce(sum(paid_paise),0)::float from checker.subscriptions where cancelled_at is null and created_at > now() - interval '30 days') as paid_30`);
  const [billing] = await q<Billing>(BILLING);
  const like = `%${f.q.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await q<Client>(
    `select * from (${CLIENT}) c where (c.email ilike $1 or c.name ilike $1)
       and case $2::text when 'paying' then c.paid_until > now() when 'ended' then c.until <= now() else true end
     order by c.created_at desc, c.id limit ${PAGE + 1} offset $3`, [like, f.show, (f.page - 1) * PAGE]);
  return { totals, billing, clients: rows.slice(0, PAGE), more: rows.length > PAGE };
});
export const adminClient = (a: Actor, id: string) => asAdmin(a, async (q) => {
  const [client] = await q<Client>(`${CLIENT} where u.id = $1`, [z.uuid().parse(id)]);
  if (!client) throw notFound();
  const subs = await q<Sub & { reference: string; by: string | null }>(
    `select s.id, s.plan_id, s.days, s.paid_paise, s.reference, s.starts_at, s.ends_at, s.created_at, s.cancelled_at, b.email as by
       from checker.subscriptions s left join checker.users b on b.id = s.created_by where s.user_id = $1 order by s.created_at desc`, [id]);
  return { client, subs, plans: await q<Plan>(PLANS), billing: (await q<Billing>(BILLING))[0] };
});

export const grantInput = z.strictObject({
  id: z.uuid(), plan: z.string().max(30), paid_paise: z.number().int().min(0).max(100_000_000), reference: z.string().trim().max(120).default(""),
});
/** Adds time after whatever the client already has. The id comes from the form, so a double tap adds it once. */
export const grant = (a: Actor, clientId: string, i: z.infer<typeof grantInput>) => asAdmin(a, async (q) => {
  const [u] = await q("select id from checker.users where id = $1 for update", [z.uuid().parse(clientId)]);
  if (!u) throw notFound();
  const [had] = await q<{ user_id: string; ends_at: Date }>("select user_id, ends_at from checker.subscriptions where id = $1", [i.id]);
  if (had) { if (had.user_id !== clientId) throw new AppError(409, "stale"); return { ends_at: had.ends_at }; }
  const [p] = await q<Plan>("select * from checker.plans where id = $1 and active", [i.plan]);
  if (!p) throw notFound();
  const [s] = await q<{ ends_at: Date }>(
    `insert into checker.subscriptions (id, user_id, plan_id, days, paid_paise, reference, created_by, starts_at, ends_at)
     select $1, $2, $3, $4::int, $5, $6, $7, t.at, t.at + make_interval(hours => 24 * $4::int)
       from (select greatest(now(), checker.trial_until($2::uuid), (select max(ends_at) from checker.subscriptions where user_id = $2::uuid and cancelled_at is null)) as at) t
     returning ends_at`, [i.id, clientId, p.id, p.days, i.paid_paise, i.reference, a.id]);
  await log(q, a, "plan.add", clientId, { plan: p.id, days: p.days, paid_paise: i.paid_paise });
  return s;
});
/** Stops a plan now. Any plan queued after it moves forward, so time already paid for is not lost. */
export const cancelSub = (a: Actor, clientId: string, subId: string) => asAdmin(a, async (q) => {
  await q("select id from checker.users where id = $1 for update", [z.uuid().parse(clientId)]);
  const [s] = await q<{ ends_at: Date; cancelled_at: Date | null; over: boolean }>(
    "select ends_at, cancelled_at, ends_at <= now() as over from checker.subscriptions where id = $1 and user_id = $2", [z.uuid().parse(subId), clientId]);
  if (!s) throw notFound();
  if (s.cancelled_at) return {};
  if (s.over) throw new AppError(409, "plan_over");
  await q(`update checker.subscriptions x set starts_at = x.starts_at - (c.ends_at - greatest(now(), c.starts_at)), ends_at = x.ends_at - (c.ends_at - greatest(now(), c.starts_at))
             from checker.subscriptions c where c.id = $1 and x.user_id = c.user_id and x.cancelled_at is null and x.id <> c.id and x.starts_at >= c.ends_at`, [subId]);
  await q("update checker.subscriptions set cancelled_at = now() where id = $1", [subId]);
  await log(q, a, "plan.cancel", clientId, { subscription: subId });
  return {};
});

export const adminPlans = (a: Actor) => asAdmin(a, async (q) => ({ plans: await q<Plan>(PLANS), billing: (await q<Billing>(BILLING))[0] }));
export const planInput = z.strictObject({
  name_en: z.string().trim().min(1).max(40), name_hi: z.string().trim().min(1).max(40), days: z.number().int().min(1).max(400),
  price_paise: z.number().int().min(0).max(100_000_000).nullable(), active: z.boolean(),
});
const canCharge = async (q: Q) => {
  const [r] = await q<{ ok: boolean }>("select exists (select 1 from checker.plans where active and price_paise is not null) and (select how_to_pay <> '' from checker.billing) as ok");
  return r.ok;
};
/** Changes apply to plans sold from now on. */
export const savePlan = (a: Actor, id: string, i: z.infer<typeof planInput>) => asAdmin(a, async (q) => {
  const [b] = await q<Billing>(`${BILLING} for update`);
  const [p] = await q("update checker.plans set name_en=$2, name_hi=$3, days=$4, price_paise=$5, active=$6 where id=$1 returning id", [id, i.name_en, i.name_hi, i.days, i.price_paise, i.active]);
  if (!p) throw notFound();
  if (b.charging_since && !(await canCharge(q))) throw new AppError(422, "cannot_charge");
  await log(q, a, "plan.edit", null, { plan: id, ...i });
  return {};
});
export const billingInput = z.strictObject({ charging: z.boolean(), trial_days: z.number().int().min(0).max(90), how_to_pay: z.string().trim().max(500) });
export const saveBilling = (a: Actor, i: z.infer<typeof billingInput>) => asAdmin(a, async (q) => {
  await q(`${BILLING} for update`);
  await q(`update checker.billing set trial_days=$2, how_to_pay=$3, charging_since = case when $1 then coalesce(charging_since, now()) end`, [i.charging, i.trial_days, i.how_to_pay]);
  if (i.charging && !(await canCharge(q))) throw new AppError(422, "cannot_charge");
  await log(q, a, "billing.edit", null, { charging: i.charging, trial_days: i.trial_days });
  return {};
});
export type AdminEvent = { id: string; actor_email: string; action: string; target_email: string | null; target: string | null; detail: Record<string, unknown>; at: Date };
export const adminLog = (a: Actor) => asAdmin(a, (q) => q<AdminEvent>(
  `select e.id::text, e.actor_email, e.action, e.target, u.email as target_email, e.detail, e.at from checker.admin_events e left join checker.users u on u.id = e.target order by e.id desc limit 200`));
