# Book Club Manager

A self-hosted web application for running a small book club.

## Overview

Book Club Manager is being built to help a club manage its full workflow in one place:

- invite-only member access via email and password
- book history and current reading pipeline
- wishlist suggestions and book voting
- meeting scheduling and date surveys
- RSVP tracking and reminder emails
- club and personal reading stats
- SQLite database export for backups

## Project Status

This project is in active implementation with the core v1 workflows now working end-to-end.

Completed so far:

- finalized product specification
- finalized implementation plan and task list
- monorepo workspace scaffolding
- shared linting and formatting tooling
- Express server with health endpoint
- Vite React client shell and protected app layout
- shared TypeScript domain types and constants
- Drizzle + SQLite database setup
- backend/frontend test setup with Vitest
- Playwright E2E coverage for core admin/member flows
- security hardening for sessions, CSRF, headers, rate limiting, and route validation
- working admin flows for user management, books, surveys, meetings, and DB export

## Tech Stack

- **Frontend:** React, Vite, React Router, TanStack Query, Tailwind CSS
- **Backend:** Node.js, Express
- **Database:** SQLite, Drizzle ORM, better-sqlite3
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

- Node.js 20+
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

Email is optional. Set the `SMTP_*` values in `.env` to send invites, password resets, and meeting reminders. Without them, reminders are skipped and the admin gets invite and reset links to share by hand.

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

## Available Commands

```bash
npm install
npm run dev
npm run build
npm run lint
npm run format:check
npm test
npm run e2e
npm run db:migrate
npm run db:smoke
```

## Notes

- In container mode, `DATABASE_URL` defaults to `/data/book-club.db` via `docker-compose.yml` so database and session data stay on the external volume.
- `.dockerignore` excludes docs, test assets, and local-only folders that are not needed to build or run the production image, reducing Docker build context.
- The product specification lives in `SPEC.md`.
- The UX/UI reference spec lives in `UX_UI_SPEC.md`.
- The implementation plan lives in `tasks/plan.md`.
- The task checklist lives in `tasks/todo.md`.
- Launch readiness and rollback notes live in `LAUNCH.md`.

## License

Currently unlicensed / private project.
