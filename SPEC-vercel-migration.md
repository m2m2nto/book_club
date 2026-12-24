# Spec Delta: Vercel Migration and Yearly Planning

Status: approved 2026-12-23

Intent: `docs/intent/vercel-migration.md`. Anything not mentioned here stays as described in `SPEC.md`.

## Objective

Put the app on Vercel at no extra cost so about 15 members can use it from their own devices, and make it fit how the club works: all of next year's books are chosen at once, and each proposer explains their choice.

The work has three parts, built in this order:

| Part | Result | Depends on |
|---|---|---|
| 1. Hosting | The current app runs on Vercel with a hosted database | none |
| 2. Yearly planning | A full year of books and dates can be entered and read | none |
| 3. Proposer notes | Each book has its proposer's notes | the proposer field in part 2 |

If January gets tight, parts 1 and 2 are enough to invite members. Part 3 can follow.

## Assumptions

1. The Vercel account is on the free Hobby plan. Its terms allow personal or non-commercial use only, which a book club meets.
2. The app starts with an empty database. The local one holds only the admin account.
3. The app uses a free `*.vercel.app` address.
4. The Docker files stay in the repository, but Docker is no longer the main way to run the app.

## Current Behavior

- One Node process serves the API and the client, and keeps a SQLite file on disk for data and sign-in sessions.
- Database calls are synchronous (`better-sqlite3`) and used throughout the server.
- Scheduling a meeting sets its book to `reading`, so a year of meetings would show every book as being read.
- An admin who adds a book is saved as the person who suggested it. The app never shows that person.
- Books have a short description and comments, but no place for the proposer's notes.

## New Behavior

### Part 1: Hosting

**Layout.** One Vercel project. The client is built to static files, and the Express app runs as one function that receives `/api/*` and `/auth/*`. All other paths return the client. This uses the standard setup, not Vercel Services, which is in beta.

**Database: Turso (hosted SQLite), free plan.** The schema and existing migrations stay in SQLite form. The same driver (`@libsql/client`) opens a local file in development and tests, so neither needs an account.

| | Turso (chosen) | Neon (Postgres) |
|---|---|---|
| Schema and migrations | Kept | Rewritten for Postgres |
| Development and tests | Local file, as now | Need a Postgres setup |
| Free storage | 5 GB | 1 GB |
| Point-in-time restore on the free plan | 1 day | 6 hours |
| When unused | **Archived after 10 days, restored by hand** | Sleeps after 5 minutes, wakes by itself |
| Ownership | Being acquired by Supabase (announced 2 October 2026), which says the service continues | No change found |

The archiving matters for a club that may not open the app for weeks. A once-a-day Vercel scheduled job runs a small query to keep the database active. If that fails and the database is archived, the data is kept and the admin restores it with one command. The README explains how.

**Async database calls.** Every database call becomes `await`ed. A missed `await` can silently skip a check or lose a write, so the `no-floating-promises` and `no-misused-promises` lint rules are turned on first.

**Transactions.** Requests can now overlap between database calls. These steps must fully succeed or change nothing:
- using an invite or reset link, which must also work only once if opened twice at the same moment
- submitting a book or date vote
- closing a survey
- creating or changing a meeting together with its book
- deleting a book

**Regions.** The function runs in Dublin (`dub1`) and the database in Ireland (`aws-eu-west-1`), so they are close together and the data stays in the EU.

**Problems in the current code that must be fixed before launch:**

| Problem | Fix |
|---|---|
| Every `/auth` request, including the sign-in check on page load, counts toward 20 per 15 minutes per network address. Members sharing one Wi-Fi network would be locked out quickly. | Limit only sign-in, forgot-password and reset-password submissions. |
| Rate limits are kept in memory, so each function instance counts separately. | Keep them as a second layer, and add Vercel's one free firewall rule: 20 sign-in attempts per address in 10 minutes. Counting only failed ones needs a paid add-on. |
| Survey closing times are saved without a time zone. Vercel runs in UTC, so surveys would close one or two hours late. | The client sends closing times as UTC. The server rejects times without a zone. |
| The production security policy allows images only from the app itself, so book covers are blocked. | Allow `https:` images. Set the security headers in `vercel.json`, because Vercel serves the client without going through Express. |

**Sessions.** They stay in the database, in a table created by a migration instead of at startup. Expired sessions are deleted at sign-in, not on every request. A sign-in lasts 30 days.

**Invite links.** They last 7 days. Password-reset links stay at 24 hours.

**Database export.** The admin still downloads a SQLite file after confirming. It is built on request and leaves out sessions and invite/reset tokens. Password hashes are included so the file can restore the club.

**Reminders.** The in-process timer does not start on Vercel. The reminder code and its tests stay for phase 2.

**Deployment.**
- A push to `main` runs the checks, applies new migrations to the production database, then deploys. A failed check or migration stops the deployment.
- Preview deployments get no production database settings.
- The first admin is created once with the existing seed command.
- In production the server refuses to start without `DATABASE_URL`, `DATABASE_AUTH_TOKEN`, `SESSION_SECRET` and `CLIENT_URL`. `CRON_SECRET` protects the daily job.
- When `DATABASE_URL` is not set, the server uses `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, the names Vercel's Turso integration sets.

### Part 2: Yearly planning

- **Proposer:** when adding or editing a book, the admin picks the member who proposed it. The default is the admin. Book pages show "Proposed by". Members who suggest a book are its proposer, as now.
- **Status:** scheduling a meeting moves a `wishlist` book to `pipeline`, and changes no other status.
- **What shows as "Reading":** a `pipeline` book shows as Reading when its meeting is the next one scheduled, or has already taken place and the book is not yet marked `read`. This is worked out when books are read from the database, so nobody has to update it each month. An admin can still set `reading` by hand.
- **Year view:** books that have a meeting show its date. The `pipeline` list is sorted by that date, with undated books last.

### Part 3: Proposer notes

- Each book has one notes section, up to 20,000 characters of plain text. Line breaks are kept, and `http` and `https` links can be clicked.
- The proposer and admins can edit it. All signed-in members can read it.
- The book page shows the notes above the comments. The proposer sees a prompt to write them when they are empty.
- New column: `books.proposer_notes`, nullable. New route: `PUT /api/books/:id/proposer-notes`.

## Commands

Existing commands keep their names. Changes:

```bash
npm run dev          # no account needed; uses a local database file
npm run db:migrate   # applies migrations to the database in DATABASE_URL
npm run db:seed      # creates the first admin in the database in DATABASE_URL
```

## Testing Strategy

- All existing server, client and Playwright tests pass on the new driver against local files.
- `resetDatabase()` still refuses any database except the local `test.db` and `e2e.db`, and always refuses a remote address.
- New tests cover:
  - using the same invite link twice at once, where only one attempt succeeds
  - a failed vote or meeting change, which leaves no partial data
  - closing times with the server in UTC
  - `/auth/me` not counting toward the sign-in limit
  - the export opening as SQLite with no sessions or tokens in it
  - the "Reading" rule with 12 meetings, before and after a meeting date
  - who may edit proposer notes, and that unsafe links are not clickable
- On the deployed app: sign in, open an invite link on a phone, reload a book page directly, see a cover, download the export.

## Success Criteria

1. A member opens an invite link from WhatsApp on their phone, sets a password and sees the 2027 books and dates.
2. Data and sign-ins survive a new deployment.
3. With 12 books and 12 meetings entered, only the next meeting's book shows as Reading.
4. A proposer can write and edit notes on their own book. Another member can read but not edit them.
5. Fifteen people on one network can sign in and browse without being blocked.
6. The daily job has run on schedule for 11 days in a row, longer than the 10-day limit, and the database is still active.
7. Vercel and Turso both show a cost of zero.
8. `npm run lint`, `npm run build`, `npm test` and `npm run e2e` pass.

## Boundaries

Added to those in `SPEC.md`:

- **Always:** test migrations on a local copy before they reach production. Keep secrets only in Vercel's settings, because the repository is public.
- **Ask first:** creating the Turso database or Vercel project, changing production settings, the first deployment, and anything that could cost money.
- **Never:** run tests or the e2e seed against a remote database. Set `ENABLE_TEST_AUTH` in production.

Once shipped, `SPEC.md` needs these updated: the self-hosting and SQLite-file constraints, the rule against services that need an account, book status rules, the export, and the data model.

## Risks

| Risk | Response |
|---|---|
| The shared TypeScript package or the Express app does not build on Vercel as planned | Try a minimal deployment first, before converting the database code. |
| The keep-alive query does not count as activity for Turso | Success criterion 6 checks it. Until then the restore steps are in the README. |
| Turso's free plan changes after the acquisition | The export and the open file format allow a move. |
| A function that has been idle responds slowly at first | Accepted on the free plan. |

## Out of Scope (Deferred)

- **Email and reminders:** phase 2. Reminders will need a scheduled job on Vercel in place of the in-process timer.
- **File attachments:** text with links is enough to start.
- **Choosing several books in one vote:** needed before the next yearly selection, late 2027.
- **Excel import:** past books are added by hand.
- **Moving a cancelled meeting's book to a new meeting:** the app blocks this today. Change the date of the existing meeting instead.

## Decisions

Made on 2026-12-23:

1. **Database:** Turso, with a daily keep-alive job.
2. **Staying signed in:** 30 days, up from 24 hours.
3. **Invite links:** valid for 7 days, up from 24 hours. Password-reset links stay at 24 hours.

## Sources

Checked 2026-12-23:

- [Vercel terms](https://vercel.com/legal/terms), [Hobby plan](https://vercel.com/docs/plans/hobby), [Express](https://vercel.com/docs/frameworks/backend/express), [Services](https://vercel.com/docs/services), [function limits](https://vercel.com/docs/functions/limitations), [regions](https://vercel.com/docs/regions), [firewall rate limits](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting)
- [Turso pricing](https://turso.tech/pricing), [archiving](https://docs.turso.tech/cli/group/unarchive), [Drizzle setup](https://docs.turso.tech/sdk/ts/orm/drizzle), [Supabase announcement](https://turso.tech/blog/turso-is-joining-supabase)
- [Neon plans](https://neon.com/docs/introduction/plans)

Scheduled jobs on the Hobby plan run at most once a day. Vercel now calls Cron Jobs a legacy feature and points new work to Vercel Schedules, so the plan must check which one to use.
