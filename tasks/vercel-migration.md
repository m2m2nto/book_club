# Implementation Plan: Vercel Migration and Yearly Planning

Status: approved 2026-12-23

Source spec: `SPEC-vercel-migration.md`

Plan and task list are both in this file. `tasks/plan.md` and `tasks/todo.md` belong to earlier work and still have unchecked items.

## Decisions

- **Prove Vercel first.** A minimal deployment comes before any database rewrite, because it is the biggest unknown.
- **Add `await` before changing the driver.** `await` also works on the current synchronous calls, so each group of routes can be converted and tested on its own. The driver change is then small.
- **Use Vercel Cron Jobs for the daily keep-alive.** Vercel calls them legacy, but the replacement, Schedules, is in beta. One daily request to a path is all this phase needs. Phase 2 reminders should look at Schedules, which support time zones.
- **Work on a branch, `vercel-migration`.** `main` stays releasable until Checkpoint B.

## Check for every task

`npm run lint`, `npm run build`, the server tests and the client tests. They don't depend on each other, so run them at the same time. Run `npm run e2e` at every checkpoint. "Tests" below means the extra tests for that task.

## Phase A: Prove hosting

- [x] **Task 1: Minimal deployment** (S) **Needs Danilo: Vercel project**
  - Done when: a deployment serves the client, `/api/health` answers from an Express function that imports server code, and reloading `/books` returns the client. No database and no secrets.
  - Verify: request all three addresses on the deployed URL.
  - Files: `vercel.json`, `api/index.ts`, `eslint.config.mjs`, `.npmrc`, `package-lock.json`
  - Depends on: none

**Checkpoint A:** passed 2026-12-23. The layout works on Vercel, with the function in Dublin on Node 24.

## Phase B: Hosted database

Tasks 2 to 5 add `await` to the code and its tests, with no change in behavior.

- [x] **Task 2: Sign-in code** (M)
  - Done when: every database call in these files is awaited, and all existing tests pass.
  - Files: `auth/passport.ts`, `auth/password-auth.ts`, `auth/reset-tokens.ts`, `routes/auth.ts`, and their tests
  - Depends on: Task 1
- [x] **Task 3: Books, wishlist, dashboard and stats** (M)
  - Done when: as Task 2.
  - Files: `routes/books.ts`, `wishlist.ts`, `dashboard.ts`, `stats.ts`, and their tests
  - Depends on: Task 1
- [x] **Task 4: Surveys and meetings** (M)
  - Done when: as Task 2.
  - Files: `routes/book-surveys.ts`, `date-surveys.ts`, `meetings.ts`, and their tests
  - Depends on: Task 1
- [x] **Task 5: Users, reminders and seeds** (M)
  - Done when: as Task 2.
  - Files: `routes/users.ts`, `services/reminders.ts`, `db/seed.ts`, `db/seed-e2e.ts`, `db/smoke.ts`, `db/test-cleanup.ts`, and their tests
  - Depends on: Task 1
- [ ] **Task 6: Sessions through Drizzle** (S)
  - Done when: the sessions table comes from a migration that also works on a database that already has it. Expired sessions are deleted at sign-in. Sign-in lasts 30 days.
  - Tests: expired session refused; expired rows removed at sign-in; cookie lasts 30 days.
  - Files: `auth/session.ts`, `auth/sqlite-session-store.ts`, `db/schema.ts`, new migration
  - Depends on: Task 2
- [ ] **Task 7: Change to `@libsql/client`** (M)
  - Done when: the app, migrations and tests use the new driver on local files, `better-sqlite3` is removed, and the two promise lint rules report no errors. `resetDatabase()` refuses every remote address.
  - Tests: the reset guard, with a remote address whose name ends in `test.db`.
  - Verify: also open a copy of the local development database and sign in.
  - Files: `db/client.ts`, `db/migrate.ts`, `db/test-global-setup.ts`, `db/test-cleanup.ts`, `eslint.config.mjs`, `package.json`
  - Depends on: Tasks 2 to 6
- [ ] **Task 8: Safe links and votes** (M)
  - Done when: a link works once even if used twice at the same moment, and a failed vote leaves nothing behind.
  - Tests: two simultaneous uses of one link; a vote that fails halfway.
  - Files: `auth/reset-tokens.ts`, `routes/auth.ts`, `routes/book-surveys.ts`, `routes/date-surveys.ts`
  - Depends on: Task 7
- [ ] **Task 9: Safe meetings, survey closing and book deletion** (M)
  - Done when: each of these fully succeeds or changes nothing.
  - Tests: a forced failure in each one.
  - Files: `routes/meetings.ts`, `routes/book-surveys.ts`, `routes/date-surveys.ts`, `routes/books.ts`
  - Depends on: Task 7

**Checkpoint B:** the whole app works locally on the new driver, and e2e passes.

## Phase C: Ready for members

- [ ] **Task 10: Rate limits** (S)
  - Done when: only sign-in, forgot-password and reset-password submissions count toward the limit.
  - Tests: 50 requests to `/auth/me` pass; repeated sign-in attempts are blocked.
  - Files: `app.ts`, `app.test.ts`
- [ ] **Task 11: Survey closing times** (S)
  - Done when: the client sends UTC, and the server rejects a time without a zone.
  - Tests: a survey closes at the right moment with the server in UTC.
  - Files: `surveys-page.tsx`, `meetings-page.tsx`, `routes/book-surveys.ts`, `routes/date-surveys.ts`
- [ ] **Task 12: Security headers and covers** (S)
  - Done when: `https:` images are allowed, and Vercel sends the headers with the client's pages.
  - Verify: a cover loads on the deployed app with no security errors in the console.
  - Files: `app.ts`, `vercel.json`
- [ ] **Task 13: Invites last 7 days** (S)
  - Done when: invites last 7 days, resets 24 hours, and any text that mentions the time matches.
  - Tests: both lifetimes.
  - Files: `auth/reset-tokens.ts`, `services/email.ts`, `admin-users-page.tsx`
- [ ] **Task 14: Database export** (M)
  - Done when: the download is a working SQLite file, built on request, without sessions or tokens.
  - Tests: open the file, compare row counts, confirm those two tables are empty.
  - Files: `routes/admin.ts`, new `services/export.ts`, `admin.test.ts`
- [ ] **Task 15: Production settings and keep-alive** (M)
  - Done when: production refuses to start if a required setting is missing, and `/api/cron/keep-alive` queries the database only with the right `CRON_SECRET`. The reminder timer does not start on Vercel.
  - Tests: missing settings; wrong, missing and correct secret.
  - Files: `env.ts`, `app.ts`, new `routes/cron.ts`, `vercel.json`, `.env.example`

All depend on Task 7. They don't depend on each other.

**Checkpoint C:** all tests and e2e pass. Danilo reviews before anything goes live.

## Phase D: Go live

- [ ] **Task 16: Deployment steps** (S)
  - Done when: a production build runs lint, type checks and unit tests, then builds, then applies migrations, and stops at the first failure. Preview builds never touch the production database.
  - Verify: run it locally against a scratch database, including with a planted failing test.
  - Files: `package.json`, `vercel.json`
  - Depends on: Task 15
- [ ] **Task 17: Create the database and launch** (S) **Needs Danilo: Turso account, secrets, approval to deploy**
  - Done when: the Ireland database, production settings and firewall rule exist, the app is deployed and the first admin can sign in.
  - Verify: sign in, invite a test member on a phone, reload a book page, see a cover, download the export, deploy again and confirm the data and sign-in survive.
  - Files: none
  - Depends on: Task 16
- [ ] **Task 18: Operating notes** (S)
  - Done when: `README.md` covers deployment, settings, backups and restoring an archived database.
  - Files: `README.md`, `CLAUDE.md`
  - Depends on: Task 17

**Checkpoint D:** the current app is live. Check after 11 days that the keep-alive ran daily and the database is active.

## Phase E: Yearly planning

- [ ] **Task 19: Proposer** (M)
  - Done when: the admin picks the proposer when adding or editing a book, and book pages show "Proposed by".
  - Tests: default is the admin; unknown member rejected; members can't change it.
  - Files: `routes/books.ts`, `books.test.ts`, `use-books.ts`, `books-page.tsx`, `book-detail-page.tsx`
  - Depends on: Task 9
- [ ] **Task 20: "Reading" rule** (M)
  - Done when: scheduling moves a `wishlist` book to `pipeline` and nothing else, and only the next or already discussed unread book shows as Reading, in the list, its filter and the book page.
  - Tests: 12 meetings, before and after a meeting date; cancelled meeting; `reading` set by hand.
  - Files: `routes/books.ts`, `routes/meetings.ts`, `routes/date-surveys.ts`, and their tests
  - Depends on: Task 9
- [ ] **Task 21: Year view** (S)
  - Done when: books show their meeting date, and the pipeline list is sorted by it with undated books last.
  - Tests: sort order.
  - Files: `routes/books.ts`, `books.test.ts`, `use-books.ts`, `books-page.tsx`
  - Depends on: Task 20

**Checkpoint E:** deploy. Danilo enters the 2027 books and dates, then sends the invites.

## Phase F: Proposer notes

- [ ] **Task 22: Saving notes** (S)
  - Done when: the new column and route work, with the 20,000-character limit.
  - Tests: proposer and admin can edit; another member can't; signed-out visitors can't read.
  - Files: `db/schema.ts`, new migration, `routes/books.ts`, `books.test.ts`
  - Depends on: Task 19
- [ ] **Task 23: Notes on the book page** (M)
  - Done when: everyone sees the notes above the comments, the proposer and admins can edit them, and the proposer sees a prompt when they are empty.
  - Tests: links open only for `http` and `https`; the edit button follows the permissions; one e2e test writes and reads notes.
  - Files: `use-books.ts`, `book-detail-page.tsx`, new notes component and its test, `e2e/app.spec.ts`
  - Depends on: Task 22
- [ ] **Task 24: Close the spec** (S)
  - Done when: `SPEC.md` describes the live app, and the delta spec is marked implemented.
  - Files: `SPEC.md`, `SPEC-vercel-migration.md`
  - Depends on: Task 23

**Checkpoint F:** every success criterion in the spec is checked on the live app.

## Risks

| Risk | Impact | Response |
|---|---|---|
| The planned layout doesn't build on Vercel | High | Task 1 tests it before anything else |
| A missed `await` skips a check | High | Convert in small groups, then the lint rules in Task 7 |
| A migration fails in production | High | Tested on a local copy; a failure stops the deployment; export first |
| The keep-alive doesn't count as use for Turso | Medium | Checked after 11 days; restore steps in the README |
