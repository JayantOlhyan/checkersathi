// Schools, in the built app: npm run build && npm run e2e:school
// Uses its own temporary database on disk, because the school is created with the command line while the server is stopped.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import axe from "@axe-core/playwright";
const AxeBuilder = axe.default ?? axe;

const PORT = process.env.PORT ?? "3198", BASE = `http://localhost:${PORT}`, OUT = "e2e/out";
mkdirSync(OUT, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), "cs-school-"));
const env = { ...process.env, DATABASE_URL: "", CHECKER_DB: join(dir, "pg"), LOCAL_SIGNIN: "1", AUTH_SECRET: "e2e-only", SCHOOLS: "1", ADMIN_EMAILS: "" };
let log = "", server;
const until = async (f, what, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error(`timeout: ${what}`); await new Promise((r) => setTimeout(r, 60)); } };
const start = async (more = {}) => {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", PORT], { env: { ...env, ...more } });
  server.stdout.on("data", (d) => (log += d)); server.stderr.on("data", (d) => (log += d));
  await until(() => fetch(BASE).then((r) => r.ok, () => false), "server start");
};
const stop = () => new Promise((r) => { server.once("exit", r); server.kill(); });
const code = (email, from) => until(() => [...log.slice(from).matchAll(new RegExp(`${email}: (\\d{6})`, "g"))].at(-1)?.[1], `code for ${email}`);
let passed = 0, failed = 0;
const step = async (name, fn) => { try { await fn(); passed++; console.log("ok   ", name); } catch (e) { failed++; console.log("FAIL ", name, "\n", e.message.split("\n").slice(0, 14).join("\n")); throw e; } };

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
const errors = [];
const page = async (ctx) => { const p = await ctx.newPage(); p.setDefaultTimeout(9000); p.on("pageerror", (e) => errors.push(`${p.url()} ${e.message}`)); return p; };
async function codeIn(p, email) {
  const from = log.length;
  await p.getByLabel("Email").fill(email); await p.getByRole("button", { name: "Send code" }).click();
  await p.getByLabel("6-digit code").fill(await code(email, from));
}
/** A finished account, without clicking through the welcome screens again. */
async function account(email, name) {
  const c = await browser.newContext(phone), p = await page(c);
  await p.goto(`${BASE}/sign-up`); await p.getByRole("checkbox").check(); await codeIn(p, email); await p.waitForURL("**/onboarding");
  const ws = await p.locator("[data-ws]").getAttribute("data-ws");
  assert.equal((await c.request.patch(`${BASE}/api/me`, { data: { name, finish: true }, headers: { "x-workspace": ws } })).status(), 200);
  return { c, p, ws };
}
const invite = async (p, email, fill) => {
  await p.goto(`${BASE}/app/school/people`); await p.getByLabel("Their email").fill(email); await fill?.(p);
  await p.getByRole("button", { name: "Make invitation link" }).click();
  return p.getByLabel("Invitation link").inputValue();
};
const accept = async (p, link) => { await p.goto(link); await p.waitForURL((u) => !u.hash); await p.getByRole("button", { name: "Join this school" }).click(); await p.waitForURL("**/app"); await p.getByLabel("Working in").waitFor(); };

try {
  await start();
  let head, exam, script, photo;
  await step("the command line makes a school for someone who already has an account", async () => {
    head = await account("head@example.test", "Principal Rao");
    assert.equal(await head.p.goto(`${BASE}/app`).then(() => head.p.getByLabel("Working in").count()), 0, "no switcher without a school");
    await stop();
    const cli = (...a) => execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/school.ts", ...a], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    assert.throws(() => cli("create", "Nobody's school", "nobody@example.test"));
    assert.match(cli("create", "Rosewood School", "head@example.test", "6"), /Created "Rosewood School" with 6 places/);
    await start();
  });
  await step("the principal opens the school, adds classes and a department", async () => {
    const { p } = head;
    await p.goto(`${BASE}/app`);
    await p.getByLabel("Working in").selectOption({ label: "Rosewood School" }); await p.getByText("There are no papers for you to mark here").waitFor();
    for (const s of ["Mathematics", "Science"]) {
      await p.goto(`${BASE}/app/classes`); await p.getByLabel("Class", { exact: true }).fill("Class 8"); await p.getByLabel("Section").fill("A"); await p.getByLabel("Subject").fill(s);
      await p.getByRole("button", { name: "Add class" }).click(); await p.waitForURL("**/app/classes/*");
    }
    await p.goto(`${BASE}/app/school/departments`); await p.getByLabel("New department").fill("Maths"); await p.getByRole("button", { name: "Add department" }).click();
    await p.getByRole("checkbox", { name: /Mathematics/ }).click(); await until(() => p.getByRole("checkbox", { name: /Mathematics/ }).isChecked(), "class linked");
  });
  let teacher, hod;
  await step("an invitation works once, only for its address, and survives signing in and the welcome screens", async () => {
    const link = await invite(head.p, "asha@example.test", (p) => p.getByLabel("Class they teach").selectOption({ label: "Class 8 A, Mathematics" }));
    assert.match(link, /\/join#[\w-]{43}$/); await head.p.screenshot({ path: `${OUT}/school-invite-390.png`, fullPage: true });
    const wrong = await account("other@example.test", "Other"); await wrong.p.goto(link); await wrong.p.getByText("different email address").waitFor();
    const c = await browser.newContext(phone), p = await page(c);
    await p.goto(link); await p.getByRole("button", { name: "Sign in", exact: true }).click(); await p.waitForURL("**/sign-in**"); await codeIn(p, "asha@example.test"); await p.waitForURL("**/onboarding");
    await p.getByRole("checkbox").check(); await p.getByRole("button", { name: "Continue" }).click(); await p.getByRole("heading", { name: "Your workspace" }).waitFor(); await p.getByRole("button", { name: "Continue" }).click();
    await p.getByRole("button", { name: "Skip for now" }).click(); await p.getByRole("button", { name: "Continue to your school" }).click(); await p.waitForURL("**/join");
    await p.getByText("Rosewood School").waitFor(); await p.screenshot({ path: `${OUT}/school-join-390.png` });
    await p.getByRole("button", { name: "Join this school" }).click(); await p.waitForURL("**/app"); await p.getByText("Your classes here have no exams yet").waitFor();
    assert.equal(await p.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage })), "{}");
    await p.goto(link); await p.getByText("expired or was already used").waitFor(); teacher = { c, p };
  });
  await step("the teacher marks in their class and never sees the other one", async () => {
    const { p } = teacher;
    await p.goto(`${BASE}/app/classes`); await p.getByText("Mathematics").waitFor(); assert.equal(await p.getByText("Science").count(), 0); assert.equal(await p.getByRole("button", { name: "Add class" }).count(), 0);
    await p.getByRole("link", { name: /Class 8 A/ }).click(); await p.getByLabel("Rolls 1 to").fill("2"); await p.getByRole("button", { name: "Add rolls" }).click(); await p.getByText("2 pupils saved").waitFor();
    await p.goto(`${BASE}/app/exams/new`); await p.getByLabel("Exam name").fill("Fractions"); await p.getByLabel("Maximum marks").fill("3"); await p.getByLabel("Marks for each question, in order").fill("3");
    await p.getByRole("button", { name: "Continue to marking scheme" }).click(); await p.waitForURL("**/setup"); await p.getByRole("button", { name: "Publish scheme" }).click(); await p.waitForURL(/exams\/[0-9a-f-]+$/); exam = p.url();
    await p.goto(`${exam}/scan?roll=1`); await p.getByRole("button", { name: /Scan roll/ }).click(); await p.waitForURL("**/pages"); script = p.url().replace("/pages", "");
    await p.getByTestId("photos").setInputFiles("fixtures/pages/1.jpg"); await p.getByRole("button", { name: /^Upload 1/ }).click(); await p.getByRole("link", { name: "Mark this paper now" }).click(); await p.waitForURL("**/review/**");
    photo = await p.locator("[data-page] img").first().getAttribute("src");
    await p.getByRole("button", { name: "Full marks" }).click(); await p.getByRole("button", { name: "Confirm question" }).click(); await p.waitForURL(script); await p.getByText("3 / 3").waitFor();
  });
  await step("with approval by a head of department, the teacher waits and the head reads the pages and approves", async () => {
    await head.p.goto(`${BASE}/app/school`); await head.p.getByLabel("Who approves a marked paper").selectOption("hod"); await head.p.getByRole("button", { name: "Save", exact: true }).click(); await head.p.getByText("Settings changed").waitFor();
    await teacher.p.reload(); await teacher.p.getByText("A head of department approves it").waitFor(); assert.equal(await teacher.p.getByRole("button", { name: "Approve paper" }).count(), 0);
    hod = await account("hod@example.test", "Head of Maths");
    const link = await invite(head.p, "hod@example.test", async (p) => { await p.getByLabel("Role").selectOption("hod"); await p.getByLabel("Department").selectOption({ label: "Maths" }); });
    await accept(hod.p, link);
    await hod.p.goto(script); await hod.p.getByAltText("Page 1 of the paper").waitFor(); assert.equal(await hod.p.getByRole("link", { name: /^Q1/ }).count(), 0); await hod.p.screenshot({ path: `${OUT}/school-hod-390.png`, fullPage: true });
    await hod.p.goto(`${script}/review/q1`); await hod.p.waitForURL(script);
    await hod.p.getByRole("checkbox").check(); await hod.p.getByRole("button", { name: "Approve paper" }).click(); await hod.p.getByRole("button", { name: "Reopen paper" }).waitFor();
    await teacher.p.reload(); await teacher.p.getByText("Approved", { exact: true }).waitFor(); assert.equal(await teacher.p.getByRole("button", { name: /Reopen|Delete/ }).count(), 0);
  });
  await step("the principal sees progress but not the paper, its photo or its exports", async () => {
    await head.p.goto(`${BASE}/app/school`); await head.p.getByRole("cell", { name: /Fractions/ }).waitFor(); await head.p.screenshot({ path: `${OUT}/school-home-390.png`, fullPage: true });
    assert.equal((await teacher.c.request.get(BASE + photo)).status(), 200);
    const id = new URL(exam).pathname.split("/").at(-1);
    for (const u of [photo, `/api/exams/${id}/exports`]) assert.equal((await head.c.request.get(BASE + u)).status(), 404, u);
    for (const u of [exam, script, `${exam}/register`, `${exam}/register/print`]) assert.ok((await (await head.c.request.get(u)).text()).includes("NEXT_HTTP_ERROR_FALLBACK;404"), u);
    assert.ok((await (await teacher.c.request.get(`${BASE}/app/school/people`)).text()).includes("/app/school"));
    await teacher.p.goto(`${BASE}/app/school/people`); await teacher.p.waitForURL("**/app/school");
  });
  await step("a tab left on the school is blocked after switching, and its writes are refused", async () => {
    const old = teacher.p, now = await page(teacher.c);
    await old.goto(`${BASE}/app/exams`); const school = await old.locator("[data-ws]").getAttribute("data-ws");
    await now.goto(`${BASE}/app`); await now.getByLabel("Working in").selectOption({ label: "My classes (private)" }); await now.getByText("Start your first exam").first().waitFor();
    await old.getByRole("alertdialog").waitFor(); await old.screenshot({ path: `${OUT}/school-other-tab-390.png` });
    const r = await teacher.c.request.post(`${BASE}/api/classes`, { data: { name: "x", section: "", subject: "" }, headers: { "x-workspace": school } });
    assert.equal(r.status(), 409); assert.equal((await r.json()).error, "wrong_workspace");
    assert.ok(!(await (await teacher.c.request.get(`${BASE}/app/exams`)).text()).includes("Fractions"));
    await old.getByRole("button", { name: "Come back here" }).click(); await old.getByText("Fractions").waitFor(); await now.getByRole("alertdialog").waitFor(); await now.close();
  });
  await step("no sideways scrolling, and axe finds no WCAG A or AA problems on the new pages", async () => {
    const bad = [];
    for (const l of ["en", "hi"]) {
      await head.c.addCookies([{ name: "cs_lang", value: l, url: BASE }]);
      for (const u of ["/app", "/app/school", "/app/school/people", "/app/school/departments", "/app/classes", "/app/more", "/workspaces", "/join"]) {
        await head.p.goto(BASE + u, { waitUntil: "load" });
        if (u.endsWith("people")) await head.p.locator("[aria-expanded=false]").first().click();
        for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1366, 768]]) { await head.p.setViewportSize({ width, height }); if (await head.p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) bad.push(`${l} ${u} ${width} scrolls sideways`); if (l === "hi" && width === 390 || l === "en" && width === 1366) await head.p.screenshot({ path: `${OUT}/school${u.replaceAll("/", "-")}-${l}-${width}.png`, fullPage: true }); }
        await head.p.setViewportSize(phone.viewport);
        for (const v of (await new AxeBuilder({ page: head.p }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()).violations) bad.push(`${l} ${u}: ${v.id} ${v.nodes[0].html.slice(0, 160)}`);
      }
    }
    await head.c.addCookies([{ name: "cs_lang", value: "en", url: BASE }]);
    assert.deepEqual(bad, []);
  });
  await step("pausing someone shuts them out on their next tap; the last principal cannot leave", async () => {
    await head.p.goto(`${BASE}/app/school/people`); await head.p.getByRole("button", { name: "Change Head of Maths" }).click(); await head.p.getByRole("button", { name: "Pause access" }).click(); await head.p.getByText("Paused", { exact: true }).waitFor();
    await hod.p.goto(script); await hod.p.waitForURL("**/workspaces"); assert.equal((await hod.c.request.get(BASE + photo)).status(), 403);
    await head.p.goto(`${BASE}/app/school`); await head.p.getByRole("button", { name: "Leave school" }).click(); await head.p.getByRole("button", { name: "Leave", exact: true }).click(); await head.p.getByText("needs at least one principal").waitFor();
  });
  await step("with the feature off, schools close and private work stays", async () => {
    await stop(); await start({ SCHOOLS: "" });
    await teacher.p.goto(exam); await teacher.p.waitForURL("**/workspaces"); await teacher.p.getByRole("button", { name: /My classes/ }).click(); await teacher.p.getByText("Start your first exam").first().waitFor();
    assert.equal((await fetch(`${BASE}/join`)).status, 404);
  });
  await step("no uncaught page errors", async () => assert.deepEqual([...new Set(errors)], []));
} catch (e) { if (!failed) { failed++; console.error(e); } for (const c of browser.contexts()) for (const [i, p] of c.pages().entries()) { console.log(p.url()); await p.screenshot({ path: `${OUT}/school-fail-${i}.png` }).catch(() => {}); } console.log(log.split("\n").filter((l) => /fail|rror/.test(l)).slice(-8).join("\n")); }
await browser.close(); server.kill(); rmSync(dir, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
