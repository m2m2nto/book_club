# Book Club Manager

A web application for running a small book club.

## Overview

Book Club Manager helps a club manage its full workflow in one place:

- invite-only member access via email and password
- book history and current reading pipeline
- a yearly session to suggest books and vote for the reading list
- meeting scheduling and date surveys
- RSVP tracking and reminder emails
- SQLite database export for backups

## Project Status

The app is live and in use. `SPEC.md` describes it as built.

## Tech Stack

- **Frontend:** React, Vite, React Router, TanStack Query, Tailwind CSS
- **Backend:** Node.js, Express
- **Database:** SQLite (Turso in production), Drizzle ORM, `@libsql/client`
- **Testing:** Vitest, Testing Library, supertest
- **Tooling:** npm workspaces, ESLint, Prettier

## Monorepo Structure

```text
packages/
  client/   # React frontend
  server/   # Express backend
  shared/   # Shared TypeScript types and constants
```

## Getting Started

### Prerequisites

- Node.js 24
- npm

### Install dependencies

```bash
npm install
```

### Environment setup

Copy the example environment file and adjust values as needed. For local admin bootstrap, set both `ADMIN_EMAIL` and `ADMIN_PASSWORD`:

```bash
cp .env.example .env
```

### Run the database migration

```bash
npm run db:migrate
```

### Start the app in development

```bash
npm run dev
```

Expected local ports:

- Client: `http://localhost:5173`
- Server: `http://localhost:3000`

### Run with Docker

Copy the example environment first, then set a strong `SESSION_SECRET` plus your admin bootstrap credentials:

```bash
cp .env.example .env
```

Start the full app in a container:

```bash
docker compose up --build -d
```

The app is then available at `http://localhost:3000`. On start the container migrates the database and creates the admin user if it doesn't exist yet.

Email is optional. Set the `SMTP_*` values in `.env` to send invites, password resets, meeting reminders, and club news. Without them, reminders and news are not emailed and the admin gets invite and reset links to share by hand.

Persistent data is stored in the named Docker volume `book-club-data`, mounted at `/data` inside the container. That means container updates won't erase the SQLite database, because the database lives outside the container filesystem.

The compose service also hardens the runtime by using a read-only root filesystem, a temporary `/tmp` tmpfs mount, dropped Linux capabilities, and `no-new-privileges`, while keeping `/data` writable for the database and session store.

### Run tests

```bash
npm test
```

### Seed the initial admin user

```bash
npm run db:seed
```

## Production

The app runs at https://clubdelecture-sigma.vercel.app: Vercel project `club_de_lecture` (functions in Dublin) with a Turso database in Ireland (`aws-eu-west-1`), connected to Production only.

### Deploy

The Vercel project is connected to `m2m2nto/book_club` on GitHub. Every merge to `main` goes live and applies new migrations to the production database. `main` is protected: changes need a pull request, and GitHub allows the merge only once its checks pass.

In Claude Code, `/release` does this for the current branch's pull request. It stops for a database export if there are new migrations, and checks the live site afterwards.

Other branches get a preview that only people signed in to Vercel can open. It has no settings or database, so only the pages load.

To deploy the current folder by hand instead, use a clean `git status`:

```bash
npm run check                           # also runs what the Vercel build skips
npx vercel@latest deploy --prod --dry   # lists the files; no .env or .db may appear
npx vercel@latest deploy --prod
```

The build runs lint, tests and the client build, checks that the compiled function starts, then applies new migrations to the production database. It stops at the first failure. `.vercelignore` keeps secrets and local databases out of the upload; without it, `packages/server/.env` would also point the migrations at a local file.

Download an export before merging or deploying a new migration. Going back to an earlier deployment does not undo a migration.

### Settings

They are stored in Vercel, for Production only. A change takes effect at the next deployment.

- `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`: set by the Turso integration. `DATABASE_URL` and `DATABASE_AUTH_TOKEN` win if set.
- `SESSION_SECRET`: changing it signs everyone out and stops calendar subscriptions, which members must then add again.
- `CRON_SECRET`: protects the daily job, which sends meeting reminders, checks on approved suggestions, and keeps the database active.
- `CLIENT_URL`: the public address, used in email links.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: the club's Gmail account. `SMTP_PASS` is a Google app password. If Gmail answers `535 Username and Password not accepted`, create a new one.
- `OPENAI_API_KEY`, `GITHUB_TOKEN`, `GITHUB_REPOSITORY`: turn on suggestions, and only when all three are set. See "Suggestions" below. `OPENAI_MODEL` replaces the default model.

Never set `ENABLE_TEST_AUTH`.

The Vercel firewall allows 20 sign-in attempts per network address in 10 minutes. After that, sign-in answers "Too Many Requests" until the 10 minutes are over.

If something fails, read the logs within the hour, because the free plan does not keep them for long:

```bash
npx vercel@latest logs --environment production --since 30m
```

### Suggestions

To turn them on:

1. At OpenAI, create a project used only for this app, with a hard monthly spending limit, and an API key in it.
2. On GitHub, signed in as the owner of the repository, create a fine-grained token for this repository only, with Issues set to read and write. If it expires, approving fails until you replace it.
3. Add both to Vercel, with `GITHUB_REPOSITORY` as `owner/name`, and deploy again.

Approving a suggestion in Manage creates a public issue with the label `suggestion`. In Claude Code, `/suggestion <issue number>` plans it, waits for your OK, and opens a pull request. `/release` puts it live, and the daily job then tells the member.

### Backups

Download the export from the app regularly, and before every migration. It is a SQLite file with all data except sessions and invite or reset links. It contains member details, password hashes and suggestion chats, drafts included, so keep it private.

To look inside one, run the app on a copy of it: `DATABASE_URL=/full/path/to/copy.db npm run dev`.

### If the database is archived

Turso archives a free database after 10 days without use. A daily job (`/api/cron/keep-alive`, 05:00 UTC) prevents this. If it happens anyway, the data is kept: open the database from Vercel → Storage, go to the Turso dashboard and unarchive its group. With the Turso CLI signed in to the same account, the command is `turso group unarchive <group-name>`. Then check the job under the project's Cron Jobs settings.

## Available Commands

```bash
npm install
npm run dev
npm run build
npm run lint
npm run format:check
npm test
npm run check:repo      # settings that have to match across files
npm run check:function  # starts the server as compiled for Vercel
npm run e2e             # browser tests against the production build
npm run check           # everything above
npm run db:migrate
npm run db:smoke
```

## Notes

- In container mode, `DATABASE_URL` defaults to `/data/book-club.db` via `docker-compose.yml` so database and session data stay on the external volume.
- `.dockerignore` excludes docs, test assets, and local-only folders that are not needed to build or run the production image, reducing Docker build context.
- The product specification lives in `SPEC.md`.
- The UX/UI reference spec lives in `UX_UI_SPEC.md`.

## License

Currently unlicensed / private project.
