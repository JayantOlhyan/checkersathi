// Full walk through the built app with an in-memory database: npm run build && npm run e2e
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import axe from "@axe-core/playwright";
const AxeBuilder = axe.default ?? axe;

const PORT = process.env.PORT ?? "3199", BASE = `http://localhost:${PORT}`, OUT = "e2e/out";
mkdirSync(OUT, { recursive: true });
// A stand-in for Google: approves at once as gina@gmail.com, or cancels when told to.
const G = { cancel: false }, codes = new Map();
const google = createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/auth") {
    const p = u.searchParams, back = new URL(p.get("redirect_uri")); back.searchParams.set("state", p.get("state"));
    if (G.cancel) back.searchParams.set("error", "access_denied"); else { codes.set("c1", p.get("nonce")); back.searchParams.set("code", "c1"); }
    res.writeHead(302, { Location: back.toString() }).end();
  } else {
    const c = { iss: "https://accounts.google.com", aud: "e2e", exp: Date.now() / 1000 + 600, nonce: codes.get("c1"), sub: "42", email: "gina@gmail.com", email_verified: true };
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ id_token: `h.${Buffer.from(JSON.stringify(c)).toString("base64url")}.s` }));
  }
}).listen(0);
let log = "";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", PORT], { env: { ...process.env, CHECKER_DB: "memory", LOCAL_SIGNIN: "1", DATABASE_URL: "", ADMIN_EMAILS: "boss@example.test", GOOGLE_CLIENT_ID: "e2e", GOOGLE_CLIENT_SECRET: "e2e", GOOGLE_STANDIN: `http://localhost:${google.address().port}` } });
server.stdout.on("data", (d) => (log += d)); server.stderr.on("data", (d) => (log += d));
const until = async (f, what, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error(`timeout: ${what}`); await new Promise((r) => setTimeout(r, 60)); } };
const code = (email) => until(() => [...log.matchAll(new RegExp(`${email}: (\\d{6})`, "g"))].at(-1)?.[1], `code for ${email}`);
const passed = [], failed = [];
const step = async (name, fn) => { try { await fn(); passed.push(name); console.log("ok   ", name); } catch (e) { failed.push(name); console.log("FAIL ", name, "\n", e.message.split("\n").slice(0, 14).join("\n")); throw e; } };

const args = ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
const browser = await chromium.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args });
const errors = [];
const watch = (p) => { p.on("pageerror", (e) => errors.push(`${p.url()} ${e.message}`)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|ERR_INTERNET/.test(m.text())) errors.push(`${p.url()} ${m.text().slice(0, 300)}`); }); p.setDefaultTimeout(9000); return p; };

async function signUp(ctx, email) {
  const p = watch(await ctx.newPage());
  await p.goto(`${BASE}/sign-up`);
  await p.getByRole("button", { name: "Send code" }).click();
  await p.getByText("Tick the box to accept").waitFor();
  await p.getByLabel("Email").fill(email);
  await p.getByRole("checkbox").check();
  await p.getByRole("button", { name: "Send code" }).click();
  const c = await code(email);
  await p.getByLabel("6-digit code").fill(c === "000000" ? "111111" : "000000");
  await p.getByText("That code is not right").waitFor();
  await p.getByLabel("6-digit code").fill(c);
  await p.waitForURL("**/onboarding");
  return p;
}
const onboard = async (p) => {
  await p.getByLabel("Your name (optional)").fill("Meera");
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("heading", { name: "Your workspace" }).waitFor();
  await p.reload();
  await p.getByRole("heading", { name: "Your workspace" }).waitFor();
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByLabel("Class or batch", { exact: true }).fill("Class 8"); await p.getByLabel("Section").fill("A"); await p.getByLabel("Subject").fill("Mathematics");
  await p.getByRole("button", { name: "Continue" }).click();
  await p.getByRole("button", { name: "Set up my first exam" }).click();
  await p.waitForURL("**/app/exams/new");
};
let examUrl, scriptUrl, classUrl;
try {
  await until(() => fetch(BASE).then((r) => r.ok, () => false), "server start");
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  const ctx = await browser.newContext({ ...phone, acceptDownloads: true });
  let p;

  await step("demo: 9/10, then 10/10 when the last line reads x = 4, then reset", async () => {
    const d = watch(await ctx.newPage());
    await d.goto(`${BASE}/demo`);
    await d.getByRole("button", { name: "Confirm question" }).click();
    await d.getByText("9 / 10").waitFor();
    await d.getByRole("button", { name: "Approve paper" }).click();
    await d.getByText("9/10").waitFor();
    await d.getByRole("button", { name: "make it x = 4" }).click();
    await d.getByRole("button", { name: "Confirm question" }).click();
    await d.getByText("10 / 10").waitFor();
    await d.getByRole("button", { name: "Reset" }).click();
    await d.getByText("Q3 still needs you").waitFor();
    await d.close();
  });
  await step("AI check: photograph a question paper, correct the scheme, use and change suggestions, next paper", async () => {
    const c = await browser.newContext({ ...phone, acceptDownloads: true }), d = watch(await c.newPage());
    const calls = [], own = [];
    d.on("request", (r) => { if (r.url().startsWith(BASE) && r.method() !== "GET") own.push(r.url()); });
    const frag = (id, questionId, text) => ({ id, pageId: "p1", questionId, kind: "math", text, cancelled: false, continuesFrom: null, issues: [] });
    // Stands in for Google in this test only. The live page talks to the real service.
    await c.route("https://generativelanguage.googleapis.com/**", async (route) => {
      const r = route.request(), body = r.postDataJSON(), task = body.contents[0].parts[0].text;
      calls.push({ key: r.headers()["x-goog-api-key"], images: body.contents[0].parts.filter((p) => p.inlineData).length, task: task.slice(0, 20) });
      const out = task.includes("draft the marking scheme") ? { total_marks: 5, issues: [], questions: [
        { label: "Q1", text: "Solve 2x + 3 = 11", max_marks: 3, choice_group: null, choose: null, answer: "x = 4", answer_origin: "proposed", mcq_key: null, criteria: ["2x = 11 - 3", "2x = 8", "x = 4"].map((description) => ({ description, marks: 1, origin: "proposed" })) },
        { label: "Q2", text: "Define photosynthesis", max_marks: null, choice_group: null, choose: null, answer: null, answer_origin: null, mcq_key: null, criteria: [] }] }
        : task.includes("transcribe and map") ? { fragments: [frag("f1", "q1", "2x = 11 - 3"), frag("f2", "q1", "2x = 8"), frag("f3", "q1", "x = 5")], pageNotes: [] }
        : { questions: [{ questionId: "q1", option: null, issues: [], nextStep: "Divide 8 by 2.", criteria: [["q1c1", 1, "f1"], ["q1c2", 1, "f2"], ["q1c3", 0, "f3"]].map(([id, units, x]) => ({ id, units, fragments: [x], reason: "8 divided by 2 is 4." })) },
          { questionId: "q2", option: null, issues: ["blank"], nextStep: null, criteria: [{ id: "q2c1", units: null, fragments: [], reason: "Nothing written." }] }] };
      if (calls.length === 1) return route.fulfill({ status: 400, json: { error: { details: [{ reason: "API_KEY_INVALID" }] } } });
      await route.fulfill({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 100 } } });
    });
    const photo = "fixtures/pages/1.jpg";
    await d.goto(`${BASE}/check`);
    await d.getByTestId("sheet-photos").setInputFiles(photo);
    await d.getByRole("button", { name: "Rotate page 1" }).click();
    await d.getByRole("button", { name: "Cover a name on page 1" }).click();
    await d.getByRole("button", { name: "Draw a cover" }).click();
    const b = await d.getByRole("img", { name: "Page 1 of the paper" }).boundingBox();
    await d.mouse.move(b.x + 20, b.y + 20); await d.mouse.down(); await d.mouse.move(b.x + 160, b.y + 60, { steps: 4 }); await d.mouse.up();
    await d.getByRole("button", { name: "Cover it" }).click();
    // The covered pixels themselves must be dark in the page that will be sent.
    await until(() => d.getByRole("img", { name: "Answer sheet, page 1" }).evaluate(async (i) => { await i.decode(); const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return c.width > c.height && g.getImageData(c.width * 0.25, c.height * 0.15, 1, 1).data[0] < 60; }), "cover burned in");
    await d.getByTestId("paper-photos").setInputFiles(photo);
    const read = d.getByRole("button", { name: "Read the question paper" });
    assert.ok(await read.isDisabled());
    await d.getByLabel("API key", { exact: true }).fill("test-key-not-real");
    assert.ok(await read.isDisabled(), "needs the no-real-pupils tick");
    await d.getByRole("checkbox").check();
    await read.click();
    await d.getByText("Google did not accept this key").waitFor();
    await read.click();
    await d.getByRole("heading", { name: "Is this your marking scheme?" }).waitFor();
    await d.getByText("Gemini worked out this answer").waitFor();
    const start = d.getByRole("button", { name: "The scheme is right. Check the paper" });
    assert.ok(await start.isDisabled());
    await d.getByLabel("Marks for Q2").fill("2");
    await d.getByRole("button", { name: "The marks are right now" }).click();
    await d.screenshot({ path: `${OUT}/check-scheme.png`, fullPage: true });
    await start.click();
    await d.getByText("Suggested by Gemini").waitFor();
    await d.screenshot({ path: `${OUT}/check-desk.png`, fullPage: true });
    assert.ok(await d.getByRole("button", { name: "Confirm question" }).isDisabled(), "nothing is filled in before Use draft");
    await d.getByRole("button", { name: "Use draft" }).click();
    await d.getByRole("button", { name: "Confirm question" }).click();
    await d.getByText("No answer was found").waitFor();
    await d.getByRole("button", { name: "Not attempted" }).click();
    await d.getByRole("button", { name: "Confirm question" }).click();
    await d.getByText("2 / 5").waitFor();
    await d.getByText("You changed 0").waitFor();
    const [file] = await Promise.all([d.waitForEvent("download"), d.getByRole("button", { name: "CSV" }).click()]);
    const csv = readFileSync(await file.path(), "utf8");
    assert.match(csv, /Q1,2,3,confirmed/); assert.match(csv, /Total,2,5/);
    await d.getByRole("button", { name: "Check the next paper" }).click();
    await d.getByText("2 questions, 5 marks").waitFor();
    assert.equal(await d.getByLabel("API key", { exact: true }).inputValue(), "test-key-not-real");
    assert.deepEqual(calls.map((x) => x.images), [1, 1, 1, 1]);
    assert.ok(calls.every((x) => x.key === "test-key-not-real"));
    assert.deepEqual(own, [], "nothing is sent to our own server");
    assert.equal(await d.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie]).includes("test-key")), false);
    await d.getByRole("button", { name: "Use a made-up one" }).click();
    await d.getByText("5 questions, 10 marks").waitFor();
    await d.screenshot({ path: `${OUT}/check-start.png`, fullPage: true });
    await c.close();
  });
  await step("signed-out deep link goes to sign-in and keeps the path", async () => {
    const d = await ctx.newPage(); await d.goto(`${BASE}/app/exams`); assert.match(d.url(), /sign-in\?next=%2Fapp%2Fexams/); await d.close();
  });
  await step("Google: cancel, forged return, sign in, then delete the account", async () => {
    const c = await browser.newContext(phone), d = watch(await c.newPage());
    await d.goto(`${BASE}/api/auth/google/callback?code=c1&state=forged`); await d.getByText("Sign-in did not finish").waitFor();
    G.cancel = true; await d.goto(`${BASE}/sign-in`); await d.screenshot({ path: `${OUT}/sign-in-google.png` });
    await d.getByRole("link", { name: "Continue with Google" }).click(); await d.getByText("Sign-in did not finish").waitFor();
    G.cancel = false; await d.goto(`${BASE}/sign-in`); await d.getByRole("link", { name: "Continue with Google" }).click(); await d.waitForURL("**/onboarding");
    assert.equal((await c.request.patch(`${BASE}/api/me`, { data: { accept_terms: true, finish: true } })).status(), 200);
    await d.goto(`${BASE}/app/settings?delete=1`); await d.getByText("This deletes the account gina@gmail.com").waitFor();
    await d.getByRole("button", { name: "Delete for good" }).click(); await d.waitForURL(`${BASE}/`);
    await d.goto(`${BASE}/app`); assert.match(d.url(), /sign-in/); await c.close();
  });
  await step("sign up, wrong code, resume onboarding after refresh", async () => { p = await signUp(ctx, "meera@example.test"); await onboard(p); });
  await step("roster: rolls 1 to 12, then CSV with a duplicate blocked and Hindi names kept", async () => {
    await p.goto(`${BASE}/app/classes`); await p.getByRole("link", { name: /Class 8 A/ }).click(); await p.waitForURL("**/app/classes/*"); classUrl = p.url();
    await p.getByLabel("Rolls 1 to").fill("12"); await p.getByRole("button", { name: "Add rolls" }).click(); await p.getByText("12 students saved").waitFor();
    const csv = (s) => ({ name: "r.csv", mimeType: "text/csv", buffer: Buffer.from(s) });
    await p.locator("input[type=file]").setInputFiles(csv("Roll No,Name\n7,आरव शर्मा\n07,Someone\n"));
    await p.getByText("appear more than once").waitFor();
    assert.ok(await p.getByRole("button", { name: /^Save/ }).isDisabled());
    await p.getByRole("button", { name: "Cancel" }).click();
    await p.locator("input[type=file]").setInputFiles(csv('\ufeffRoll No,Name\n7,आरव शर्मा\n8,"=HYPERLINK(""x"")"\n'));
    await p.getByRole("button", { name: "Save 2 students" }).click(); await p.getByText("आरव शर्मा").waitFor();
  });
  await step("exam: total mismatch blocks publishing, fixing it allows it", async () => {
    await p.goto(`${BASE}/app/exams/new`);
    await p.getByLabel("Exam name").fill("Algebra"); await p.getByLabel("Maximum marks").fill("10"); await p.getByLabel("Marks for each question, in order").fill("1, 2, 3");
    await p.getByText("3 questions, 6 marks").waitFor();
    await p.getByRole("button", { name: "Continue to marking scheme" }).click(); await p.waitForURL("**/setup");
    await p.getByText("Questions add up to 6. The exam is out of 10.").waitFor();
    assert.ok(await p.getByRole("button", { name: "Publish scheme" }).isDisabled());
    await p.getByRole("button", { name: "Add question" }).click();
    const q4 = p.getByRole("region", { name: "Q4", exact: true });
    await q4.getByLabel("Marks for Q4").fill("4");
    await p.getByRole("region", { name: "Q3", exact: true }).getByRole("button", { name: "Split into 3 steps of 1" }).click();
    await p.getByText("Draft saved").waitFor();
    await p.reload(); await p.getByText("10 / 10").waitFor();
    await p.getByRole("button", { name: "Publish scheme" }).click(); await p.waitForURL(/exams\/[0-9a-f-]+$/); examUrl = p.url();
  });
  await step("scan roll 07 with the camera, rotate, reorder", async () => {
    await p.goto(`${examUrl}/scan?roll=07`);
    await p.getByRole("button", { name: "Scan roll 07" }).click(); await p.waitForURL("**/pages");
    await p.getByRole("button", { name: "Open camera" }).click();
    await p.waitForFunction(() => document.querySelector("video")?.videoWidth > 0);
    await p.screenshot({ path: `${OUT}/camera-390.png` });
    await p.getByRole("button", { name: "Take photo" }).click(); await p.getByRole("button", { name: "Done (1)" }).waitFor();
    await p.evaluate(() => { window.__track = document.querySelector("video").srcObject.getTracks()[0]; });
    await p.getByRole("button", { name: "Done (1)" }).click();
    assert.equal(await p.evaluate(() => window.__track.readyState), "ended");
    await p.getByRole("button", { name: "Remove page 1" }).click(); await p.getByText("Page removed").waitFor();
    await p.getByTestId("photos").setInputFiles(["fixtures/pages/2.jpg", "fixtures/pages/1.jpg", "fixtures/pages/3.jpg"]);
    await p.getByText("3 pages for roll 07").waitFor();
    await p.getByRole("button", { name: "Move page 2 earlier" }).click();
    for (let i = 0; i < 4; i++) await p.getByRole("button", { name: "Rotate page 1" }).click();
    await p.getByTestId("photos").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") });
    await p.getByText("could not be opened").waitFor();
  });
  await step("upload survives a dropped connection and resends only what failed", async () => {
    let n = 0, sent = 0;
    await p.route("**/api/attempts/*/pages/*", (r) => { sent++; return n++ === 1 ? r.abort("internetdisconnected") : r.continue(); });
    await p.getByRole("button", { name: "Upload 3 pages" }).click();
    await p.getByRole("button", { name: "Try failed pages again" }).waitFor(); assert.equal(sent, 3);
    await p.screenshot({ path: `${OUT}/upload-failed-390.png`, fullPage: true });
    await p.getByRole("button", { name: "Try failed pages again" }).click();
    await p.getByRole("heading", { name: "3 pages saved" }).waitFor(); assert.equal(sent, 4);
    await p.getByRole("link", { name: /Next: scan roll 08/ }).waitFor();
  });
  await step("mark roll 07: 2 of 3 on Q3, mark a place, 9/10 approved", async () => {
    await p.getByRole("link", { name: "Mark this paper now" }).click(); await p.waitForURL("**/review/**"); scriptUrl = p.url().replace(/\/review.*/, "");
    await p.getByRole("button", { name: "Mark the place" }).click();
    const img = p.getByAltText("Page 1 of the paper"); const b = await img.boundingBox();
    await p.mouse.move(b.x + 60, b.y + 40); await p.mouse.down(); await p.mouse.move(b.x + 200, b.y + 90); await p.mouse.up();
    await p.locator("[data-box]").waitFor();
    for (let i = 0; i < 2; i++) { await p.getByRole("button", { name: "Full marks" }).click(); await p.getByRole("button", { name: "Confirm question" }).click(); }
    await p.getByRole("heading", { name: "Q3" }).waitFor();
    const row = (n) => p.getByRole("group", { name: `Step ${n}` });
    await row(1).getByRole("button", { name: "1", exact: true }).click(); await row(2).getByRole("button", { name: "1", exact: true }).click();
    await p.getByText("2 given, 1 pending").waitFor();
    assert.ok(await p.getByRole("button", { name: "Confirm question" }).isDisabled());
    await p.screenshot({ path: `${OUT}/review-390.png` });
    await p.getByLabel("Flag a problem").selectOption("unreadable");
    await row(3).getByRole("button", { name: "0", exact: true }).click();
    assert.ok(await p.getByRole("button", { name: "Confirm question" }).isDisabled());
    await p.getByLabel("Flag a problem").selectOption("");
    await p.getByRole("button", { name: "Confirm question" }).click();
    await p.getByRole("heading", { name: "Q4" }).waitFor();
    await p.getByRole("button", { name: "Full marks" }).click(); await p.getByRole("button", { name: "Confirm question" }).click();
    await p.waitForURL(scriptUrl); await p.getByText("9 / 10").waitFor();
    assert.ok(await p.getByRole("button", { name: "Approve paper" }).isDisabled());
    await p.getByLabel("Comment for the student").fill("Check the last division again.");
    await p.getByRole("checkbox").check(); await p.getByRole("button", { name: "Approve paper" }).click();
    await p.getByRole("button", { name: "Reopen paper" }).waitFor();
    await p.reload(); await p.getByText("9 / 10").waitFor();
    assert.equal(await p.getByLabel("Comment for the student").inputValue(), "Check the last division again.");
  });
  await step("PDF becomes two pages for roll 08, roll 09 absent, 07 cannot be scanned twice", async () => {
    await p.goto(`${examUrl}/scan`); await p.getByRole("button", { name: "Scan roll 01" }).waitFor();
    await p.getByLabel("Roll number").fill("9"); await p.getByRole("button", { name: "Mark absent" }).click(); await p.getByText("Roll 09 saved").waitFor();
    await p.getByLabel("Roll number").fill("7"); await p.getByRole("button", { name: "Scan roll 07" }).click(); await p.getByText("Roll 07 already has a paper").waitFor(); await p.getByRole("button", { name: "Change roll" }).click();
    await p.getByLabel("Roll number").fill("8"); await p.getByRole("button", { name: "Scan roll 08" }).click(); await p.waitForURL("**/pages");
    await p.getByTestId("pdf").setInputFiles("fixtures/two-pages.pdf"); await p.getByRole("button", { name: "Upload 2 pages" }).click(); await p.getByRole("heading", { name: "2 pages saved" }).waitFor();
  });
  await step("register and downloads agree, and the formula in a name stays text", async () => {
    await p.goto(`${examUrl}/register`); await p.getByText("1 of 12 approved.").waitFor(); await p.getByText("Interim: 10 still open.").waitFor(); await p.getByText("1 absent.").waitFor();
    const [d] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: "CSV" }).click()]);
    assert.match(d.suggestedFilename(), /INTERIM-10-open\.csv$/);
    const csv = readFileSync(await d.path(), "utf8"); assert.match(csv, /07,आरव शर्मा,1,2,2,4,9,10,90,Approved/); assert.equal(csv.trim().split("\r\n").length, 2);
    const [x] = await Promise.all([p.waitForEvent("download"), p.getByRole("link", { name: /Excel/ }).click()]); assert.equal(readFileSync(await x.path()).subarray(0, 2).toString(), "PK");
    await p.goto(`${examUrl}/register/print`); await p.pdf({ path: `${OUT}/register.pdf`, format: "A4" });
  });
  await step("reopen, change Q3, 10/10; an edit from a stale tab is refused", async () => {
    await p.goto(scriptUrl); await p.getByRole("button", { name: "Reopen paper" }).click(); await p.getByLabel("Reason").fill("Misread the last line"); await p.getByRole("button", { name: "Reopen", exact: true }).click();
    await p.getByText("To mark", { exact: true }).waitFor();
    const q3 = await p.getByRole("link", { name: /Q3/ }).getAttribute("href");
    const old = watch(await ctx.newPage()); await old.goto(BASE + q3);
    await p.goto(BASE + q3); await p.getByRole("group", { name: "Step 3" }).getByRole("button", { name: "1", exact: true }).click(); await p.getByText("Saved", { exact: true }).waitFor();
    await old.getByRole("group", { name: "Step 1" }).getByRole("button", { name: "0", exact: true }).click(); await old.getByText("changed in another tab").waitFor(); await old.close({ runBeforeUnload: false });
    await p.getByRole("button", { name: "Confirm question" }).click(); await p.waitForURL(scriptUrl); await p.getByText("10 / 10").waitFor();
    await p.getByRole("checkbox").check(); await p.getByRole("button", { name: "Approve paper" }).click(); await p.getByRole("button", { name: "Reopen paper" }).waitFor();
  });
  await step("camera denied falls back to choosing photos", async () => {
    const c2 = await browser.newContext({ ...phone, storageState: await ctx.storageState() });
    await c2.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError")); });
    const d = watch(await c2.newPage()); await d.goto(`${examUrl}/scan?roll=10`); await d.getByRole("button", { name: "Scan roll 10" }).click(); await d.getByRole("button", { name: "Open camera" }).click(); await d.getByText("Camera access is off").waitFor(); await c2.close();
  });
  await step("another account gets 404 for pages, API and photos", async () => {
    const c2 = await browser.newContext(phone); const o = await signUp(c2, "other@example.test"); await onboard(o);
    await p.goto(`${examUrl}?tab=papers`); await p.getByRole("link", { name: "08", exact: true }).click(); await p.waitForURL("**/scripts/*"); await p.goto(p.url() + "/pages");
    const photo = await p.locator("ol img").first().getAttribute("src");
    assert.equal((await ctx.request.get(BASE + photo)).status(), 200);
    for (const u of [scriptUrl, examUrl, `${examUrl}/register`, classUrl, BASE + photo, `${BASE}/api${new URL(examUrl).pathname.slice(4)}/exports`]) {
      const r = await c2.request.get(u), body = await r.text();
      // Pages stream behind a loading screen, so Next has already sent 200 when it finds nothing. Check the words instead.
      if (r.status() !== 404) { assert.ok(/\/app\//.test(u) && body.includes("NEXT_HTTP_ERROR_FALLBACK;404"), u); }
      assert.ok(!/Algebra|आरव|HYPERLINK/.test(body), `leak in ${u}`);
    }
    assert.equal((await (await browser.newContext()).request.get(BASE + photo)).status(), 401);
    assert.equal((await ctx.request.patch(`${BASE}/api/me`, { data: { name: "x" }, headers: { Origin: "https://evil.test" } })).status(), 403);
    await c2.close();
  });

  let adminState, clientUrl;
  await step("admin: only the listed login gets in; charging, a 1 day plan and the scan block work", async () => {
    assert.ok((await (await ctx.request.get(`${BASE}/admin`)).text()).includes("NEXT_HTTP_ERROR_FALLBACK;404"));
    assert.equal((await ctx.request.put(`${BASE}/api/admin/billing`, { data: { charging: false, trial_days: 90, how_to_pay: "" } })).status(), 404);
    const c2 = await browser.newContext({ viewport: { width: 1366, height: 768 } }); const b = watch(await c2.newPage());
    await b.goto(`${BASE}/admin`); await b.waitForURL(/sign-in\?next=%2Fadmin/);
    await b.getByLabel("Email").fill("boss@example.test"); await b.getByRole("button", { name: "Send code" }).click();
    await b.getByLabel("6-digit code").fill(await code("boss@example.test")); await b.getByRole("heading", { name: "Clients" }).waitFor();
    await b.getByText("Charging is off").waitFor();
    await b.getByRole("link", { name: "Plans", exact: true }).click(); await b.getByLabel("Charge for scanning").check(); await b.getByLabel("Free trial").fill("0"); await b.getByLabel("How to pay").fill("UPI to test@upi, then message the office."); await b.getByRole("button", { name: "Save charging" }).click(); await b.getByText("Charging needs at least one plan").waitFor();
    const day = b.getByRole("form", { name: "1 day" }); await day.getByLabel("Price").fill("49"); await day.getByRole("button", { name: "Save plan" }).click(); await day.getByText("Saved.").waitFor();
    await b.getByRole("button", { name: "Save charging" }).click(); await b.getByText("Saved.").nth(1).waitFor();
    await p.goto(`${examUrl}/scan?roll=11`); await p.getByRole("button", { name: "Scan roll 11" }).click(); await p.getByText("Your plan has ended, so new").waitFor();
    await p.goto(`${BASE}/app/settings/plan`); await p.getByText("₹49").waitFor(); await p.getByText("UPI to test@upi").waitFor(); await p.screenshot({ path: `${OUT}/plan-ended-390.png` });
    await b.goto(`${BASE}/admin?show=ended`); await b.getByRole("link", { name: /Meera.*meera@example/ }).click(); await b.waitForURL("**/clients/*"); clientUrl = new URL(b.url()).pathname;
    await b.getByLabel("Payment reference").fill("UPI 123"); await b.getByRole("button", { name: "Add plan" }).dblclick(); await b.getByText("Plan added.").waitFor();
    await b.reload(); assert.equal(await b.getByRole("button", { name: "Cancel plan" }).count(), 1); await b.getByText("1 day, ₹49").waitFor();
    assert.ok(!/Algebra|आरव/.test(await b.content()));
    await p.goto(`${examUrl}/scan?roll=11`); await p.getByRole("button", { name: "Scan roll 11" }).click(); await p.waitForURL("**/pages");
    adminState = await c2.storageState(); await c2.close();
  });

  const adminPages = { admin: "/admin", "admin-client": clientUrl, "admin-plans": "/admin/plans", "admin-log": "/admin/log" };
  const pages = { check: "/check", landing: "/", demo: "/demo", signin: "/sign-in", help: "/help", privacy: "/privacy" };
  const appPages = { home: "/app", exams: "/app/exams", exam: new URL(examUrl).pathname, papers: new URL(examUrl).pathname + "?tab=papers", setup: new URL(examUrl).pathname + "/setup", newexam: "/app/exams/new", scan: new URL(examUrl).pathname + "/scan", pages: new URL(scriptUrl).pathname + "/pages", paper: new URL(scriptUrl).pathname, register: new URL(examUrl).pathname + "/register", queue: "/app/review", classes: "/app/classes", roster: new URL(classUrl).pathname, more: "/app/more", settings: "/app/settings", connections: "/app/settings/connections", plan: "/app/settings/plan" };
  // Leave one paper open so the review desk itself is measured too.
  await p.goto(`${examUrl}?tab=papers&status=review`); await p.getByRole("link", { name: "08", exact: true }).click(); await p.waitForURL("**/scripts/*");
  appPages.desk = new URL(await p.getByRole("link", { name: /^Q3/ }).evaluate((a) => a.href)).pathname;
  const state = await ctx.storageState();
  const sizes = [[320, 640], [360, 740], [390, 844], [430, 932], [768, 1024], [844, 390], [1024, 768], [1366, 768], [1440, 900]];
  const over = [];
  const soft = (n, f) => step(n, f).catch(() => {});
  await soft("no sideways scrolling at 9 sizes in both languages", async () => {
    await Promise.all(["en", "hi"].map(async (l) => {
      const c = await browser.newContext(); await c.addCookies([{ name: "cs_lang", value: l, url: BASE }]);
      const g = watch(await c.newPage());
      for (const [k, u] of Object.entries({ ...pages, signup: "/sign-up", ...appPages, ...adminPages })) {
        if (k === "home" || k === "admin") await c.addCookies((k === "admin" ? adminState : state).cookies.filter((x) => x.name !== "cs_lang"));
        await g.goto(BASE + u, { waitUntil: "load" });
        for (const [width, height] of sizes) {
          await g.setViewportSize({ width, height });
          const x = await g.evaluate(() => { const w = document.documentElement.clientWidth; return document.documentElement.scrollWidth > w ? [...document.querySelectorAll("body *")].filter((e) => e.getBoundingClientRect().right > w + 1).slice(0, 3).map((e) => e.tagName + "." + String(e.className).slice(0, 60)) : null; });
          if (x) over.push(`${l} ${k} ${width}: ${x.join(" | ")}`);
          if (k === "desk" && width === 844) await g.screenshot({ path: `${OUT}/desk-${l}-landscape.png` });
          if ([390, 1366].includes(width)) await g.screenshot({ path: `${OUT}/${k}-${l}-${width}.png`, fullPage: k === "landing" || width === 390 && k !== "desk" });
        }
      }
      await c.close();
    }));
    assert.deepEqual(over, []);
  });
  await soft("axe finds no WCAG A or AA problems", async () => {
    const found = [];
    // Signed out for the public pages: a signed-in visitor to /sign-in is sent home and the form would never be checked.
    const c = await browser.newContext(phone); const g = await c.newPage();
    for (const [k, u] of Object.entries({ ...pages, signup: "/sign-up", recover: "/recover", terms: "/terms", how: "/how-it-works", ...appPages, ...adminPages })) {
      if (k === "home" || k === "admin") await c.addCookies((k === "admin" ? adminState : state).cookies);
      await g.goto(BASE + u, { waitUntil: "load" });
      const r = await new AxeBuilder({ page: g }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      for (const v of r.violations) found.push(`${k}: ${v.id} ${v.nodes[0].html.slice(0, 160)} ${v.nodes[0].any[0]?.message ?? ""}`);
    }
    await c.close(); assert.deepEqual(found, []);
  });
  await soft("no uncaught page errors", async () => assert.deepEqual([...new Set(errors)], []));
} catch (e) { if (!failed.length) { failed.push("setup"); console.error(e); } for (const c of browser.contexts()) for (const [i, p] of c.pages().entries()) await p.screenshot({ path: `${OUT}/fail-${i}.png` }).catch(() => {}); console.log(log.split("\n").filter((l) => /fail|rror/.test(l)).slice(-8).join("\n")); if (errors.length) console.log("page errors:", [...new Set(errors)].slice(0, 5)); }
await browser.close(); server.kill(); google.close();
console.log(`\n${passed.length} passed, ${failed.length} failed`);
process.exit(failed.length ? 1 : 0);
