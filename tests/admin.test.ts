import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as A from "@/lib/admin";
import { asSystem, asUser } from "@/lib/db";
import { SAMPLE_SCHEME } from "@/lib/sample";
import type { Principal } from "@/lib/access";
import * as S from "@/lib/service";
import { teacher } from "./helpers";

process.env.CHECKER_DB = "memory";
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "";
process.env.ADMIN_EMAILS = "Boss@example.test, second@example.test";
const bad = (code: string) => expect.objectContaining({ code });
const DAY = 86400_000;
let boss: Principal & { email: string };
const buy = (client: string, plan: string, id = randomUUID() as string) => A.grant(boss, client, { id, plan, paid_paise: 4900, reference: "UPI 1" });
const charge = (on: boolean, trial_days = 0) => A.saveBilling(boss, { charging: on, trial_days, how_to_pay: "Pay by UPI" });
const near = (d: Date | null, ms: number) => expect(Math.abs(+d! - ms)).toBeLessThan(60_000);
const exam = async (u: Principal) => {
  const c = await S.createClass(u, { name: "8", section: "", subject: "" });
  const e = await S.createExam(u, { class_id: c.id, title: "Secret title", subject: "", set_label: "A", medium: "en", exam_date: null, scheme: SAMPLE_SCHEME });
  await S.publishExam(u, e.id, { revision: 1, confirm: false });
  return e.id;
};
const scan = (u: Principal, e: string, roll: string, as: "scan" | "absent" = "scan", replace_absent = false) => S.openAttempt(u, { exam_id: e, roll, as, replace_absent });

beforeAll(async () => {
  boss = await teacher("boss@example.test");
  await A.savePlan(boss, "day", { name_en: "1 day", name_hi: "1 दिन", days: 1, price_paise: 4900, active: true });
});
beforeEach(() => charge(false));

describe("who is an admin", () => {
  it("only the logins in ADMIN_EMAILS, whatever their case", () => {
    expect(A.isAdmin("boss@example.test")).toBe(true);
    expect(A.isAdmin("boss@example.test.evil.test")).toBe(false);
    expect(A.isAdmin("")).toBe(false);
  });
  it("every admin function refuses a teacher", async () => {
    const t = await teacher("teacher@example.test");
    const calls = [A.adminOverview(t, { q: "", show: "all", page: 1 }), A.adminClient(t, t.id), A.grant(t, t.id, { id: randomUUID(), plan: "day", paid_paise: 0, reference: "" }),
      A.cancelSub(t, t.id, randomUUID()), A.adminPlans(t), A.saveBilling(t, { charging: false, trial_days: 90, how_to_pay: "" }),
      A.savePlan(t, "day", { name_en: "x", name_hi: "x", days: 400, price_paise: 0, active: true }), A.adminLog(t)];
    for (const c of calls) await expect(c).rejects.toEqual(bad("not_found"));
  });
  it("a teacher cannot write a plan even with raw SQL", async () => {
    const u = await teacher();
    await expect(asUser(u, (q) => q("insert into checker.subscriptions (id, user_id, days, paid_paise, starts_at, ends_at) values (gen_random_uuid(), $1, 400, 0, now(), now() + interval '400 days')", [u.id]))).rejects.toThrow(/permission denied/);
    await expect(asUser(u, (q) => q("update checker.billing set charging_since = null"))).rejects.toThrow(/permission denied/);
    await expect(asUser(u, (q) => q("select checker.access_until($1)", [boss.id]))).rejects.toThrow(/permission denied/);
  });
});

describe("what an admin sees", () => {
  it("counts, never titles, pupils or marks", async () => {
    const u = await teacher("client@example.test");
    const e = await exam(u);
    await S.importRoster(u, (await S.listClasses(u))[0].id, { students: [{ roll: "1", name: "Pupil Name" }] });
    await scan(u, e, "1"); await scan(u, e, "2", "absent");
    const list = await A.adminOverview(boss, { q: "CLIENT@", show: "all", page: 1 });
    expect(list.clients).toHaveLength(1);
    expect(list.clients[0]).toMatchObject({ exams: 1, papers: 1 });
    expect(JSON.stringify([list, await A.adminClient(boss, u.id), await A.adminLog(boss)])).not.toMatch(/Secret title|Pupil Name/);
    await expect(S.getExam(boss, e)).rejects.toEqual(bad("not_found"));
    expect((await A.adminOverview(boss, { q: "%", show: "all", page: 1 })).clients).toHaveLength(0);
  });
});

describe("plans", () => {
  it("nobody is limited while charging is off", async () => {
    const u = await teacher(); await scan(u, await exam(u), "1");
    expect((await A.myPlan(u.id)).state).toBe("free");
  });
  it("without a plan only new scans stop, and buying a day opens them", async () => {
    const u = await teacher(), e = await exam(u);
    const a = await scan(u, e, "1"); await scan(u, e, "3", "absent");
    await charge(true);
    expect((await A.myPlan(u.id)).state).toBe("ended");
    await expect(scan(u, e, "2")).rejects.toEqual(bad("plan_needed"));
    await expect(scan(u, e, "3", "scan", true)).rejects.toEqual(bad("plan_needed"));
    expect((await S.getRegister(u, e)).rows.map((r) => r.roll)).toEqual(["01", "03"]);
    expect((await scan(u, e, "1")).id).toBe(a.id);
    await scan(u, e, "4", "absent");
    expect((await A.adminOverview(boss, { q: "", show: "ended", page: 1 })).clients.some((c) => c.id === u.id)).toBe(true);
    await buy(u.id, "day");
    expect((await A.myPlan(u.id)).state).toBe("paid");
    await scan(u, e, "2");
    await asSystem((q) => q("update checker.subscriptions set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day' where user_id = $1", [u.id]));
    await expect(scan(u, e, "5")).rejects.toEqual(bad("plan_needed"));
  });
  it("early users get the whole trial from the day charging starts", async () => {
    const u = await teacher();
    await asSystem((q) => q("update checker.users set created_at = now() - interval '90 days' where id = $1", [u.id]));
    await charge(true, 7);
    const p = await A.myPlan(u.id);
    expect(p.state).toBe("trial"); near(p.until, Date.now() + 7 * DAY);
    await buy(u.id, "week"); near((await A.myPlan(u.id)).until, Date.now() + 14 * DAY);
  });
  it("day, week and month add up; a double tap counts once; cancelling keeps the rest", async () => {
    const u = await teacher(), id = randomUUID();
    await Promise.all([buy(u.id, "day", id), buy(u.id, "day", id)]);
    await buy(u.id, "week"); await buy(u.id, "month");
    let c = await A.adminClient(boss, u.id);
    expect(c.subs).toHaveLength(3); near(c.client.paid_until, Date.now() + 38 * DAY);
    await A.cancelSub(boss, u.id, c.subs.find((s) => s.plan_id === "week")!.id);
    c = await A.adminClient(boss, u.id);
    near(c.client.paid_until, Date.now() + 31 * DAY);
    await A.cancelSub(boss, u.id, id); await A.cancelSub(boss, u.id, id);
    c = await A.adminClient(boss, u.id);
    near(c.client.paid_until, Date.now() + 30 * DAY);
    near(c.subs.find((s) => s.plan_id === "month")!.starts_at, Date.now());
  });
  it("charging needs a price and a way to pay, and stays valid", async () => {
    await expect(A.saveBilling(boss, { charging: true, trial_days: 7, how_to_pay: " ".trim() })).rejects.toEqual(bad("cannot_charge"));
    await charge(true, 90);
    await expect(A.savePlan(boss, "day", { name_en: "1 day", name_hi: "1 दिन", days: 1, price_paise: null, active: true })).rejects.toEqual(bad("cannot_charge"));
    expect((await A.adminPlans(boss)).plans[0].price_paise).toBe(4900);
  });
  it("deleting an account keeps the payment, without the person", async () => {
    const u = await teacher(), id = randomUUID(); await buy(u.id, "day", id);
    await S.deleteAccount(u.id);
    const [s] = await asSystem((q) => q("select user_id, paid_paise from checker.subscriptions where id = $1", [id]));
    expect(s).toEqual({ user_id: null, paid_paise: 4900 });
  });
});
