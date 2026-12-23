# Spec: Simple Book Club Manager

## Objective

Build a very small, self-hosted web application for managing one informal book club of up to 30 members with no required paid services.

The product goal is not to create a polished SaaS platform. The goal is to give a small club one simple place to answer the recurring questions:

- What are we reading now?
- What books have been suggested?
- Which book should we read next?
- When and where is the next meeting?
- Who is coming?
- What have we already read?

Success for v1 means the club can run its core operating loop in the app:

1. Admin adds members and sends each an invite link.
2. Members set a password and sign in.
3. Members suggest books on the wishlist.
4. Admin opens a ranked survey and members vote.
5. The winning book moves to the pipeline.
6. Admin schedules a meeting, directly or through a date survey.
7. Members RSVP.
8. After the meeting, admin marks the book as read and the club keeps history.

Visual and interaction standards for future UI work live in `UX_UI_SPEC.md`.

## Product Constraints

- The app is for one small book club, not a multi-club SaaS product.
- Target club size is fewer than 30 members.
- The app should be understandable and maintainable by a non-technical club admin.
- The app must not require paid third-party services.
- The core workflow must work without outbound email configured (not yet true in production, see Known Issues).
- Prefer manual admin workflows over automation when automation adds setup, infrastructure, or maintenance complexity.
- Prefer fewer concepts and fewer screens over highly configurable workflows.
- v1 should prioritize the shortest path to running book selection and meeting planning.

## Tech Stack

| Layer | Choice |
|-------|--------|
| Frontend | React (Vite), React Router, TanStack Query |
| UI | Tailwind CSS + shadcn/ui components |
| Backend | Node.js, Express |
| Database | SQLite via `better-sqlite3` |
| ORM | Drizzle ORM |
| Auth | Session-based email/password auth with admin-created users |
| Email | Nodemailer over SMTP (production only; logged to the console otherwise) |
| Scheduler | `node-cron`, inside the server process |
| Book metadata | Open Library search API (free, no account) |
| Monorepo | npm workspaces |
| Runtime | Node.js 20+ |
| Timezone | Europe/Luxembourg |

## Deployment Constraints

- Must run locally or on a free/low-cost self-hosted environment.
- Must not require paid databases, paid auth providers, paid email providers, or paid hosting.
- SQLite is the only required persistence layer.
- Backups are handled by downloading or copying the SQLite database file.
- v1 must not depend on external paid APIs.

## Commands

Repository commands:

```bash
npm install
npm run dev
npm run build
npm run lint
npm run typecheck
npm run format:check
npm test
npm run db:migrate
npm run db:seed
npm run e2e
```

Package-level commands may include:

```bash
npm run dev --workspace @book-club/server
npm run dev --workspace @book-club/client
npm run test --workspace @book-club/server
npm run test --workspace @book-club/client
```

## Project Structure

```text
book-club/
  package.json              # workspace root
  SPEC.md                   # living product specification
  UX_UI_SPEC.md             # visual and interaction guidance
  tasks/
    plan.md                 # implementation plan
    todo.md                 # task checklist
  packages/
    client/                 # React frontend
      src/
        components/         # Reusable UI components
        pages/              # Route pages
        hooks/              # Custom React hooks
        lib/                # API client, utilities
        main.tsx
      index.html
      vite.config.ts
      package.json
    server/                 # Express backend
      src/
        routes/             # Route handlers
        middleware/         # Auth and role guards
        db/
          schema.ts         # Drizzle schema source of truth
          migrations/       # SQL migrations
        services/           # Business logic
        index.ts            # Server entry point
      package.json
    shared/                 # Shared types and constants
      src/
        types.ts
        constants.ts
      package.json
```

## V1 Scope

This section describes what the app does today.

### Authentication & Member Management

| # | Feature | Behavior |
|---|---------|-------------------|
| A1 | Email + password login | Members and admins sign in with email and password. No self-registration. |
| A2 | Initial admin bootstrap | One initial admin is created with `npm run db:seed` from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. |
| A3 | User creation | Admin creates a user with email, name, and role. The user has no password until they use an invite link. |
| A4 | Invite and reset links | Admin can send an invite or password-reset link. Links work once and expire after 24 hours. Outside production the link is also returned to the admin. |
| A5 | Forgot password | A user can request a reset link from the login page. |
| A6 | Admin manages users | Admin can list users, edit name and role, deactivate, reactivate, and soft-delete users. |
| A7 | Access revocation | Deactivated or soft-deleted users cannot log in and are blocked from protected API requests. |
| A8 | Historical retention | Ratings, comments, votes, and RSVPs remain after user soft-delete. |
| A9 | Role enforcement | Admin-only actions are blocked for regular users in both API and UI. |

### Books & Reading History

| # | Feature | Behavior |
|---|---------|-------------------|
| B1 | Book list | Members can view all books and filter by status. |
| B2 | Book details | Shows title, author, cover, description, status, date read, average rating, ratings, and comments. |
| B3 | Book statuses | `wishlist`, `pipeline`, `reading`, and `read`. |
| B4 | Wishlist suggestions | Any member can suggest a book with title, author, and optional description and cover URL. It starts as `wishlist`. |
| B5 | Open Library search | Title, author, cover, and description can be filled from an Open Library search. If the lookup fails, details are entered by hand. |
| B6 | Admin book management | Admin can add, edit, delete, and change status and `dateRead` for books. |
| B7 | Ratings | Each member can rate a book from 1 to 5 once and later update the rating. |
| B8 | Comments and private notes | Members can post public comments, or private notes only they can see. Oldest first. |
| B9 | Comment moderation | Members can edit and delete their own comments. Admins can delete any comment. |

### Ranked Book Surveys

| # | Feature | Behavior |
|---|---------|-------------------|
| V1 | Create a survey | Admin picks wishlist books, a closing time, and 1 to 3 votes per member. |
| V2 | Ranked voting | Members rank their choices. Ranks 1, 2, and 3 score 3, 2, and 1 points. |
| V3 | Locked votes | A submitted vote cannot be changed. Voting stops at the closing time. |
| V4 | Close a survey | Admin closes the survey and the top book moves to `pipeline`. |
| V5 | Tie handling | A tie sets the survey to `tie-break-required` and the admin picks one of the tied books. |

### Meetings, Date Surveys & RSVPs

| # | Feature | Behavior |
|---|---------|-------------------|
| M1 | Schedule a meeting | Admin sets date, time, location, and optionally a book. That book moves to `reading`. |
| M2 | One meeting per book | A book can be linked to at most one meeting. |
| M3 | Date surveys | Admin proposes two or more dates. Members select every date that suits them and can change their choice until it closes. |
| M4 | Confirm a date | Admin closes the date survey with one option, which creates the meeting. |
| M5 | Meeting list and detail | Members see date, time, location, book, RSVPs with counts, and recap. |
| M6 | RSVP | Members can answer `yes`, `no`, or `maybe` and change it through the day of the meeting. RSVPs close the next day, or when the meeting is cancelled. |
| M7 | Recap and status | Admin can edit or cancel a meeting, mark it `completed`, and add a recap. |

### Reminder Emails

| # | Feature | Behavior |
|---|---------|-------------------|
| R1 | Daily job | Runs at 08:00 Europe/Luxembourg inside the server process. |
| R2 | Seven-day reminder | Sent to active members 7 days before a scheduled meeting, with an RSVP request. |
| R3 | One-day follow-up | Sent the day before to active members who have not responded. |
| R4 | No duplicates | Each reminder is recorded and sent once per member and meeting. |
| R5 | Opt-out | Members flagged `emailReminderOptOut` are skipped. There is no screen to change the flag. |

### Dashboard & Stats

| # | Feature | Behavior |
|---|---------|-------------------|
| D1 | Dashboard | Shows the next meeting, the member's RSVP state, pending RSVPs, and open surveys. |
| D2 | Action feedback | Member and admin actions show visible success or error feedback. |
| D3 | Admin panel | Admins see user, meeting, and survey counts and first-run guidance. |
| D4 | Club stats | Books read per year and average rating per book. |
| D5 | Personal stats | Books rated, average rating, rating distribution, and comment count. |

### Admin Utilities

| # | Feature | Behavior |
|---|---------|-------------------|
| U1 | Database export | Admin can download the full SQLite database file, including auth and session tables. |
| U2 | Export confirmation | The download needs a confirmation step, valid for 60 seconds. |

## Known Issues

- A new production database has no tables until `npm run db:migrate` is run. The Docker image does not run it, or the admin seed, on start.
- In production without SMTP, invite and reset links fail, so new members cannot set a password.
- In production without SMTP, the reminder job stops the server process when a reminder is due.
- `docker-compose.yml` does not pass the `SMTP_*` variables to the container, so both email issues apply to Docker even when they are set in `.env`.
- The API error handler takes three arguments instead of the four Express needs, so unknown routes return `500` instead of `404` and errors skip the `{ data, error }` envelope.

## Not Implemented

Considered for v1 but not built:

- Changing your own password while signed in (use a reset link)
- Editing a user's email address
- Copyable reminder text for sharing outside the app
- Simple one-click votes on suggested books (ranked surveys are used instead)
- A screen for the reminder opt-out

## Data Model

`packages/server/src/db/schema.ts` is the source of truth.

```text
User
  id, email UNIQUE, name, avatarUrl nullable, passwordHash nullable,
  passwordSetAt nullable, role (admin|user), active, deletedAt nullable,
  emailReminderOptOut, createdAt, updatedAt

AuthToken
  id, userId, type (invite|password-reset), tokenHash UNIQUE, expiresAt,
  consumedAt nullable, createdByUserId nullable, createdAt

Book
  id, title, author, coverUrl nullable, description nullable,
  openLibraryId nullable, status (wishlist|pipeline|reading|read),
  dateRead nullable, suggestedByUserId nullable, createdAt, updatedAt

Rating
  id, bookId, userId, score (1-5), createdAt, updatedAt
  UNIQUE(bookId, userId)

Comment
  id, bookId, userId, text, isPrivate, createdAt, updatedAt

BookSurvey
  id, title, maxVotes, closesAt, createdByUserId,
  status (open|closed|tie-break-required), resolvedByUserId nullable,
  resolvedBookId nullable, createdAt, updatedAt

BookSurveyOption
  id, surveyId, bookId

BookSurveyVote
  id, surveyId, surveyOptionId, userId, rank, createdAt
  UNIQUE(surveyId, userId, rank)

Meeting
  id, date, time, location, bookId nullable UNIQUE,
  status (scheduled|completed|cancelled), recap nullable, createdAt, updatedAt

DateSurvey
  id, meetingId nullable, title, closesAt, createdByUserId,
  status (open|closed), time, location, bookId nullable,
  confirmedOptionId nullable, createdAt, updatedAt

DateSurveyOption
  id, dateSurveyId, proposedDate

DateSurveyVote
  id, dateSurveyId, dateSurveyOptionId, userId, createdAt
  UNIQUE(dateSurveyId, dateSurveyOptionId, userId)

RSVP
  id, meetingId, userId, status (yes|no|maybe), respondedAt, updatedAt
  UNIQUE(meetingId, userId)

ReminderDelivery
  id, meetingId, userId, type (seven-day|one-day), createdAt
  UNIQUE(meetingId, userId, type)
```

## API Routes

```text
Health
  GET  /api/health

Auth
  POST /auth/login
  POST /auth/logout
  POST /auth/forgot-password
  POST /auth/reset-password      # also accepts invite tokens
  GET  /auth/me
  GET  /auth/csrf

Users (admin)
  GET    /api/users
  POST   /api/users
  PATCH  /api/users/:id
  DELETE /api/users/:id          # soft-delete
  POST   /api/users/:id/send-invite
  POST   /api/users/:id/send-password-reset
  POST   /api/users/:id/reactivate

Books
  GET    /api/books
  GET    /api/books/search       # Open Library
  GET    /api/books/:id
  POST   /api/books              # admin
  PATCH  /api/books/:id          # admin
  DELETE /api/books/:id          # admin
  PUT    /api/books/:id/rating
  GET    /api/books/:id/ratings
  POST   /api/books/:id/comments
  GET    /api/books/:id/comments
  PATCH  /api/books/:id/comments/:commentId
  DELETE /api/books/:id/comments/:commentId

Wishlist
  GET    /api/wishlist
  POST   /api/wishlist

Book Surveys
  GET    /api/book-surveys
  GET    /api/book-surveys/:id
  POST   /api/book-surveys                  # admin
  POST   /api/book-surveys/:id/vote
  PATCH  /api/book-surveys/:id/close        # admin
  PATCH  /api/book-surveys/:id/resolve-tie  # admin

Meetings
  GET    /api/meetings
  GET    /api/meetings/:id
  POST   /api/meetings           # admin
  PATCH  /api/meetings/:id       # admin
  DELETE /api/meetings/:id       # admin, marks as cancelled
  PUT    /api/meetings/:id/rsvp
  GET    /api/meetings/:id/rsvps

Date Surveys
  GET    /api/date-surveys
  GET    /api/date-surveys/:id
  POST   /api/date-surveys             # admin
  POST   /api/date-surveys/:id/vote
  PATCH  /api/date-surveys/:id/close   # admin, creates the meeting

Dashboard and Stats
  GET    /api/dashboard
  GET    /api/stats/club
  GET    /api/stats/me

Admin Utilities
  POST   /api/admin/export-db/confirm
  GET    /api/admin/export-db
```

## Code Style

Use TypeScript everywhere in strict mode. Prefer small named exports, explicit input validation, and consistent API envelopes.

```ts
export const getBookById = async (req: Request, res: Response) => {
  const parsed = bookIdParamsSchema.safeParse(req.params);

  if (!parsed.success) {
    return res.status(422).json({
      data: null,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid book id.' },
    });
  }

  const book = await bookService.getById(parsed.data.id, req.user!.id);

  if (!book) {
    return res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'Book not found.' },
    });
  }

  return res.json({ data: book, error: null });
};
```

Conventions:

- TypeScript strict mode only.
- ESLint + Prettier.
- Functional React components with hooks.
- Named exports preferred.
- API responses use `{ data, error }`.
- Use correct HTTP codes: `401`, `403`, `404`, `422`.
- Comments in UI are oldest first.
- State-changing client requests use CSRF protection when cookie-based auth is active.
- Admin creation flows should provide visible success/error feedback rather than relying only on list refreshes.
- Member save actions should provide immediate visible feedback.
- Use shared toast/banner patterns rather than ad hoc copy where possible.
- Form labels and action copy should use consistent title casing across the admin workflow.
- After successful create actions, prefer offering a contextual next step, such as opening the created record.
- Avoid adding abstractions for future features until v1 needs them.

## Testing Strategy

| Layer | Tool | Scope |
|-------|------|-------|
| Backend unit | Vitest | Services, utilities, vote logic, password utilities |
| Backend integration | Vitest + supertest | API routes with SQLite test database |
| Frontend unit | Vitest + React Testing Library | Components, hooks, forms, permission-based rendering |
| E2E | Playwright | Critical flows: login, invite and reset links, add book, rate, survey vote, RSVP |

Required coverage areas:

- auth and role enforcement
- deactivated/soft-deleted user access blocking
- user creation, invite links, and password reset
- ranked survey voting, closing, and tie-breaking
- date surveys
- ratings, public comments, and private notes
- RSVP creation and updates
- reminder recipients and duplicate protection
- database export authorization

## Boundaries

### Always

- Validate all inputs server-side.
- Enforce role-based access on every protected API route.
- Block deactivated or soft-deleted users from protected API requests.
- Keep API responses consistent with the `{ data, error }` envelope.
- Preserve historical data when users are soft-deleted.
- Protect state-changing routes with CSRF validation for cookie-authenticated sessions.
- Keep security headers and rate limiting enabled on production-facing routes.
- Prefer simple manual workflows over automated infrastructure in v1.
- Keep the data model small unless a v1 requirement clearly needs another table.

### Ask first

- Adding new kinds of email.
- Adding more cron jobs, queues, or background workers.
- Adding third-party integrations beyond Open Library.
- Adding new roles beyond `admin` and `user`.
- Changing the core data model or unique constraints.
- Changing auth flow or enabling self-registration.
- Removing or replacing an existing v1 feature.
- Adding any new paid service or dependency that requires an account.

### Never

- Allow self-registration in v1.
- Store plaintext passwords.
- Expose internal stack traces or raw internal errors to clients.
- Physically delete user historical activity records when a user is soft-deleted.
- Require paid services for core functionality.
- Expose private notes to anyone but their author through the app.
- Implement chat, file sharing, native mobile, multi-club support, or reading progress tracking in v1.

## Success Criteria

The v1 app is complete when all of the following are true:

1. A seeded initial admin can sign in with email and password.
2. Admin can create a member and send an invite link, and the member can set a password and sign in.
3. A member can recover access through a reset link.
4. Non-registered, deactivated, and soft-deleted users are blocked from the app.
5. Admin can add, edit, delete, and change status for books.
6. Members can suggest, rate, and comment on books.
7. Admin can run a ranked survey, and the winner moves to the pipeline, including after a tie.
8. Admin can schedule, edit, and cancel meetings, directly or from a date survey.
9. Members can RSVP `yes`, `no`, or `maybe` and update it until RSVPs close.
10. Reminder emails go out 7 days and 1 day before a meeting, once per member.
11. The dashboard and stats pages show current club activity.
12. Admin can export the SQLite database after a confirmation step.
13. Core actions provide clear success or error feedback in the UI.
14. The items under Known Issues are fixed.
15. `npm run dev`, `npm run build`, `npm run lint`, `npm test`, and `npm run e2e` all succeed.

## Open Questions

None for v1 at this time.

## Out of Scope for V1

- Third-party SSO providers
- Chat or messaging
- File sharing
- Reading progress tracking
- Native mobile app
- Multi-club support
