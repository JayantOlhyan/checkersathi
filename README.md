# CheckerSathi

A mobile-first exam-checking app for individuals in India, in English and Hindi: teachers, tutors and anyone else with papers to check. It is not a school management product. This version covers the whole **manual** loop: class, marking scheme, scan, mark, approve, register, export. It makes no AI calls.

## Run it

Needs Node 20.9 or newer. No keys, no database to install.

```bash
npm install
npm run seed     # optional: a made-up class of 30, part marked
npm run dev      # http://localhost:3000
```

Sign in as `demo@checkersathi.test` (or any address). The 6-digit code is printed in the terminal that runs the server. `/demo` needs no account.

Stop the server before running `npm run seed`: the embedded database allows one process at a time. Data lives in `.data/`; delete that folder to start over.

**Trying it on a phone:** browsers allow the live camera only on `https` or `localhost`. Over `http://192.168.x.x` the app falls back to "Choose photos". To test the real camera, put it on an https preview.

## Production

| Variable | Needed | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | Postgres 16. The login role must be able to create a schema and a role |
| `AUTH_SECRET` | yes | Long random string |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | one of these two | Google sign-in, the main way in |
| `SMTP_URL`, `MAIL_FROM` | one of these two | Emailed codes, the fallback |
| `DATABASE_CA` | for Supabase | The database host's own certificate, as text |
| `ADMIN_EMAILS` | for an admin | Admin logins, separated by commas |
| `LOCAL_SIGNIN` | never in public | Prints codes in the terminal |

`npm run db:migrate`, `npm run build`, `npm start`. A real database is never migrated automatically. `npm run db:rollback -- --yes` undoes the latest migration and **deletes the data in its tables**: first plans and payment records, then, if run again, everything else.

The login role does not need to be a superuser. It needs `createrole` and must own the database, or be allowed to create a schema in it.

### Google sign-in

In Google Cloud: set up the consent screen (External, app name, support email), then create an OAuth client of type **Web application** with this redirect address, and put its ID and secret in the settings above:

`https://YOUR-SITE/api/auth/google/callback`

The app asks only for `openid email`. It accepts Gmail addresses and Google Workspace addresses. For any other address Google does not run the mailbox, so the teacher uses an emailed code. If both ways in are missing, the sign-in page says so and offers the demo.

### Netlify

`netlify.toml` holds the build. Set the variables in the site's settings, for production only. Things to know:

- A request can carry about 4.5 MB of image. Pages are capped at 4 MB.
- **On the Free plan all sites in a team share 300 credits a month, and when they run out every site goes offline.** A production deploy costs 15. That is why pushes to GitHub should not deploy by themselves, and why Netlify Database is not used: it costs 10 credits for each hour it is awake.
- Free-plan functions run in Ohio. Put the database near them (US East), or every tap waits for several trips across the world. Pupils' papers are then stored and processed in the United States: say so in the school's agreement.
- Previews are switched off, because they would use the live database.

## Admin and subscriptions

Put admin emails in `ADMIN_EMAILS` (locally, in `.env.local`), sign in with that email, then open `/admin`. If it is unset on your own machine, `admin@checkersathi.test` is the admin. Nobody can become an admin from inside the app, and everyone else gets a 404.

- **Clients:** accounts, exam and paper counts, plan status. Admin pages and their queries never read pupils, photos, titles or marks.
- **Plans:** 1 day, 1 week and 1 month (30 days). They start with no price, and a plan without a price is hidden from teachers.
- **Charging is off by default**, so everyone uses the app free. Turning it on needs a price and a "How to pay" line. From then on, a teacher whose trial and plan have ended can't scan a **new** paper. Marking, exporting and deleting existing papers always stays open.
- **Payments happen outside the app.** An admin records the amount and reference, and the time is added after whatever the client already has. There is no payment gateway, invoice, tax or refund handling.
- Every admin change is kept in the log. Code: `lib/admin.ts`, `db/migrations/002_billing.sql`.

## How data moves

```
phone camera / photo / PDF
   | re-encoded on the device to JPEG, longest side 2400 px, SHA-256
   v
PUT page  ->  server checks owner, type, size, hash  ->  checker.page_blobs (never updated)
   | manifest: order and rotation
   v
teacher marks each step  ->  decisions + audit row  ->  approve (freezes the total)
   v
register  ->  CSV / XLSX (approved only) / browser print
```

Nothing leaves the server that runs the app. There is no analytics and no third-party script. Google is contacted only when someone chooses Google sign-in.

- Everything is in one Postgres schema, `checker`. Requests run as the role `checker_app` with row-level security on the signed-in user, on top of owner checks in `lib/service.ts`.
- Marks are integers in the exam's smallest unit, so quarter marks never drift. Rules are in `lib/scheme.ts` and `lib/scoring.ts`, which the demo and the server share.
- A published scheme is frozen. Publishing a change sends only affected questions back to be confirmed.
- One live approval per paper, enforced by a unique index. Reopening keeps the history.
- Each write carries a revision, so a stale tab is refused instead of overwriting.

## AI providers

| Provider | Status |
|---|---|
| Manual | Works |
| Google Gemini, own key, on the public page `/check` | Built as a trial. **No real Gemini call has been made yet**: tests use a stand-in for Google |
| Saved key, MCP | Not built. The settings page says "Not available yet" |

`/check` needs no account, database or server key. The browser sends the photos, scheme and the teacher's key straight to Google (`connect-src` in `next.config.ts` allows that one host). Nothing reaches this server and nothing is saved.

- `lib/ai/contracts.ts`: prompts, response shapes and checks, no network. A suggestion that cites no line, exceeds its row or rests on unclear writing becomes "you decide", never a zero.
- `lib/ai/gemini.ts`: the only provider, behind the `Provider` interface. Model ids are pinned there.
- One paper takes 2 requests, and reading a question paper takes 1. All questions go in one request because free keys allow few requests a day. The phase 06 prompt expects one question per request; change that when there is a worker and a budget.
- "Use draft" copies suggestions and never confirms them. The teacher confirms each question.
- With a free key Google may use the content and people may read it, so the page asks for made-up or own test papers only. A teacher's tick is not a technical check.

## Checks

```bash
npm run typecheck && npm run lint && npm test
npm run build && npm run e2e     # needs Chrome; CHROME=/path/to/chrome if not in /usr/bin
```

On a Mac: `CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" npm run e2e`

Results on 22 December 2026, Linux, Node, Chrome:

| Check | Outcome |
|---|---|
| Type check, lint, production build | Clean |
| Unit and service tests | 75 of 75 on the embedded database. The 56 that existed before the AI trial also passed on Postgres 16 with a login that is not a superuser |
| Migrate, roll back, migrate again | Works on Postgres 16 |
| Browser walkthrough | 19 of 19 steps: AI check with a stand-in for Google, Google sign-in and account deletion (against a stand-in, not Google itself), admin login, charging and plans, signup, roster, scheme, camera (a fake video feed), dropped upload, marking, approval, exports, reopen, stale tab, denied camera, second account locked out |
| Sideways scrolling | None at 320, 360, 390, 430, 768, 1024, 1366, 1440 and 844x390, both languages |
| axe, WCAG 2.2 A and AA rules | No violations on the pages scanned at 390 px, in English. Automated rules only; no screen-reader test |
| Lab load on `/`, `/demo`, `/sign-in` (4x CPU slowdown, 1.6 Mbps, local server) | Largest paint under 0.8 s, layout shift 0.001 or less. Not field data. INP not measured |

Tests never use `DATABASE_URL`. To test on Postgres, migrate a throwaway database and set `TEST_DATABASE_URL`.

## Where this departs from the master prompt

- **Schemes are frozen JSON per version**, not separate question and criterion tables. Every paper needs the exact scheme it was marked with.
- **Page photos are stored in Postgres.** Simple and private for a pilot. Budget roughly 50 MB for 30 papers of 4 pages. Move to object storage before many people use it.
- **The stored "original" is the re-encoded JPEG**, not the camera file. It strips location data and saves mobile data.
- **Uploads go page by page**, then one call saves the order. A dropped page is resent alone.
- **PDF export is the browser's print dialog.**
- **Accounts are separate from TeacherSathi.** The sibling products use different systems (TeacherSathi: Next 14 and Supabase; GateSathi: Next 16, MongoDB and NextAuth), so there is no shared login to join yet.

## Not built

AI suggestions inside accounts (saved keys, spend limits, prompt templates, jobs); school roles, moderation, invitations; online payment, invoices and tax; MCP; page-edge detection, cropping and straightening; computer-to-phone handoff; encrypted offline drafts (unsent photos are lost if the tab closes, and the app warns first); annotated PDFs and pupil feedback slips; TeacherSathi sync.

## Before other people's papers

- Test on real Android and iPhone cameras. Only a fake feed has been used.
- The blur and darkness warnings use untuned guesses for limits.
- A lawyer has not read the privacy and terms pages. Pupils are minors, so India's data protection law applies: get a parent's or guardian's permission first.
- Set up backups, a deletion schedule and a support address.
