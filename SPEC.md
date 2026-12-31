# Spec: Simple Book Club Manager

## Objective

Build a very small, self-hosted web application for managing one informal book club of up to 30 members with no required paid services.

The product goal is not to create a polished SaaS platform. The goal is to give a small club one simple place to answer the recurring questions:

- What are we reading now?
- What are we reading later?
- Which books should we read next year?
- When and where is the next meeting?
- Who is coming?
- What have we already read?
- Who wants which books ordered?

### Usage story

Marta is a member, not the organizer. She opens the app a few times a month, usually on her phone from a link in the group chat or an email, and should never have to learn how it works.

1. **December.** The admin opens the yearly session. Members suggest books, then each gives 1 to 5 points to 5 books suggested by others. The 12 books with the most points become next year's reading list.
2. **Before each meeting.** Members mark the dates that suit them. The admin confirms one and chooses the book or books to discuss.
3. **Any time.** Home shows the next meeting, its books, and what comes later. Members answer Coming, Maybe, or Not coming.
4. **Afterwards.** The admin marks the meeting as done and its books move to the books read.

Members have two pages, Home and Books. Admins also have Manage. Settings, next to Log out, holds each person's own choices. The app is in English and French. Votes, date polls and book orders appear on Home when they need an answer.

Visual and interaction standards for future UI work live in `UX_UI_SPEC.md`.

## Product Constraints

- The app is for one small book club, not a multi-club SaaS product.
- Target club size is fewer than 30 members.
- The app should be understandable and maintainable by a non-technical club admin.
- The app must not require paid third-party services. An optional feature may use one, if the app works without it.
- The core workflow must work without outbound email configured.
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
| Scheduler | Vercel Cron in production; `node-cron` inside the server process when self-hosted |
| Book metadata | Open Library search API (free, no account) |
| Monorepo | npm workspaces |
| Runtime | Node.js 20+ |
| Timezone | Europe/Luxembourg |

## Deployment Constraints

- Must run locally or on a free/low-cost self-hosted environment.
- Must not require paid databases, paid auth providers, paid email providers, or paid hosting.
- SQLite is the only required persistence layer.
- Backups are handled by downloading or copying the SQLite database file.
- v1 must not depend on external paid APIs. Suggestions use one, and are off without it.

## Commands

Repository commands:

```bash
npm install
npm run dev
npm run build
npm run lint
npm run typecheck
npm run check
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
  tasks/                    # plans of larger changes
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
| A2 | Initial admin bootstrap | One initial admin is created with `npm run db:seed` from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. The Docker image migrates the database and creates this admin on start if missing. |
| A3 | User creation | Admin creates a user with email, name, and role. The user has no password until they use an invite link. |
| A4 | Invite and reset links | Admin can send an invite or password-reset link. Links work once. Invites expire after 7 days, reset links after 24 hours. Without SMTP, and outside production, the admin gets the link to share by hand. |
| A5 | Forgot password | A user can request a reset link by email from the login page. Without SMTP they ask the admin for one. |
| A6 | Admin manages users | Admin can list users, edit name and role, deactivate, reactivate, and soft-delete users. |
| A7 | Access revocation | Deactivated or soft-deleted users cannot log in and are blocked from protected API requests. |
| A8 | Historical retention | Ratings, comments, votes, and RSVPs remain after user soft-delete. |
| A9 | Role enforcement | Admin-only actions are blocked for regular users in both API and UI. |
| A10 | Welcome page | Someone who is not signed in sees a public page at `/` that says what the site is, why it was made and what it does, with a link to sign in. It shows no club data; its books and dates are examples. Links to other pages lead to the sign-in form, then to the page. |

### Books & Reading History

| # | Feature | Behavior |
|---|---------|-------------------|
| B1 | Book list | Members can view the reading list and the books read. |
| B2 | Book details | Shows title, author, cover, description, status, month, year published, pages, and proposer. A book without a cover gets a drawn one with its title. |
| B3 | Book statuses | `wishlist` (suggested), `pipeline` (on the reading list), `reading` (planned for a meeting), and `read`. |
| B4 | Reading list and history | The Books page shows the reading list, then the books read, by year. Each book shows its author, month, and proposer, when known; the year published and pages are in its details. The month is the date read, or before that the month suggested for it, which is also shown on Home and when planning a meeting. |
| B5 | Open Library search | Title, author, cover, and description can be filled from an Open Library search. If the lookup fails, details are entered by hand. |
| B6 | Admin book management | Admin can add, edit, and delete books, and change status, `dateRead`, suggested month, year published, pages, and proposer. A proposer's name links the member with that name; without exactly one match it is kept as text. |
| B7 | Ratings (hidden) | No screen. The API and saved ratings are kept. |
| B8 | Comments and private notes (hidden) | No screen. The API and saved comments are kept. |

### Yearly Session

Called a book survey in the code and API.

| # | Feature | Behavior |
|---|---------|-------------------|
| V1 | Start a session | Admin sets a name and the last day for suggestions, and can include earlier suggestions that were not chosen. Only one session runs at a time. |
| V2 | Suggestions | Any member can suggest books until the deadline, and remove their own. The admin can add or remove any until voting opens. A book is listed once; books already read or planned are refused. |
| V3 | Voting | Admin opens voting, which closes suggestions. Each member votes for up to 5 books, giving 1 to 5 points and using each number once. Members cannot vote for their own suggestions. Votes can be changed until voting ends. |
| V4 | Hidden scores | Nobody sees scores until voting is closed. Admins see how many members voted. |
| V5 | Result | Admin closes voting. The 12 books with the most points move to `pipeline`; with 12 suggestions or fewer, all do. |
| V6 | Tie handling | A tie for the last places sets the session to `tie-break-required` and the admin chooses among the tied books. |

### Meetings, Date Surveys & RSVPs

| # | Feature | Behavior |
|---|---------|-------------------|
| M1 | Schedule a meeting | Admin sets date, time, location, and any number of books. Those books move to `reading`. |
| M2 | One meeting per book | A book can be planned for one meeting. Removing it or cancelling the meeting returns it to `pipeline`. |
| M3 | Date surveys | Admin proposes two or more dates. Members select every date that suits them and can change their choice until it closes. |
| M4 | Confirm a date | Admin closes the date survey with one option and chooses the books, which creates the meeting. |
| M5 | Meeting detail | Members see date, time, location, books, and who is coming. |
| M6 | RSVP | Members can answer `yes`, `no`, or `maybe` and change it through the day of the meeting. RSVPs close the next day, or when the meeting is cancelled. Until then, an admin can set, change, or remove any member's answer from the meeting page, for example when someone says in the group chat that they can't come. The member is not emailed about it. |
| M7 | Edit and finish | Admin can edit or cancel a meeting. Marking it done sets it to `completed` and its books to `read`, with the meeting date. The recap has no screen. |

### Book Orders

Members buy books together. The app collects who wants what; buying and paying happen outside it.

| # | Feature | Behavior |
|---|---------|-------------------|
| O1 | Start an order | Any member can start one, with a name, 1 to 100 books, the last day to choose, and a coordinator: the active member who places the order, themselves unless they choose another. Several orders can run at once. |
| O2 | Books | Picked from the reading list and the books read, or found in Open Library or typed in. The order keeps its own copy of the title, author and cover, so a book added there does not join the club's list. |
| O3 | Choose | Until the deadline, every member can tick the books they want, one copy each, or answer "Nothing for me", and change it. |
| O4 | Who wants what | Every member sees the coordinator and, for each book, the number of copies and the names, also after the deadline. |
| O5 | Correct | Whoever started the order, or an admin, can change the deadline, also to reopen it, and the coordinator, or delete the order with its choices after confirming. The books cannot be changed. |
| O6 | Find it | Books lists the open orders, with closed ones folded. Home asks for an answer while an order is open. |
| O7 | Tell members | There are no emails about orders. Whoever can correct an order can copy a ready-made text for the group chat. |

### Notifications

| # | Feature | Behavior |
|---|---------|-------------------|
| N1 | Email members | "Email members about this" is ticked by default when an admin asks for dates, plans, edits or cancels a meeting, confirms a date, starts a session, opens voting, closes voting, or settles a tie. Not offered for a meeting whose day has passed. |
| N2 | Recipients | Every active member, admins included, except those flagged `emailReminderOptOut`. One email per language, with hidden recipients. |
| N3 | Nothing to tell | Saving a meeting without changing its date, time, place, or books sends nothing. Closing a vote that ends in a tie sends nothing until the tie is settled. |
| N4 | Failure | The change is saved even if the email fails, in one language or both. The admin is told either way, with the number of members whose address the mail server accepted. |
| N5 | Message for the chat | Admins can copy the same ready-made text, link included, to paste in the group chat. Where the browser allows it, mostly on phones, they can also open the share menu with it. It is in the admin's own language. Works without SMTP. |
| N6 | Last chance | The daily job emails members who have not answered a date survey, or not voted, the day before it closes. Suggestions have no such email. |
| N7 | Add to calendar | Every member can add an upcoming meeting to their calendar from its page. Emails about a planned or changed meeting carry the same event as an attachment. Events last 2 hours, as the app does not ask when a meeting ends. |
| N8 | Organizer alert | The daily job emails admins the day after a date survey, the suggestions, or the vote reaches its deadline, if it still needs them. |
| N9 | Calendar subscription | Each member has a private calendar address in Settings, with all meetings except cancelled ones. It needs no sign-in, works while the member is active, and changes only if `SESSION_SECRET` does. |
| N10 | Suggestions | Admins get an email when a suggestion is sent or a question about it is answered. The member who made it gets one for a question, for the decision, and when it is live. |

### Reminder Emails

| # | Feature | Behavior |
|---|---------|-------------------|
| R1 | Daily job | On Vercel, runs with the daily job at 05:00 UTC, which can start up to an hour late. Self-hosted, runs at 08:00 Europe/Luxembourg inside the server process. Skipped in production without SMTP. |
| R2 | Seven-day reminder | Sent to active members 7 days before a scheduled meeting. Those who have not answered are asked to. |
| R3 | Day-before reminder | Sent the day before to active members, except those who answered Not coming. Those who have not answered are asked to. |
| R4 | No duplicates | Each reminder is recorded and sent once per member and meeting. Moving a meeting to another day, today or later, clears its answers and reminders, so members are asked and reminded again. |
| R5 | Opt-out | Members can turn off reminders and club news with a checkbox in Settings, and every such email says so. A second checkbox turns off only the day-before reminder. Invites and password resets are always sent. |

### Home & Manage

| # | Feature | Behavior |
|---|---------|-------------------|
| D1 | Home | Shows what needs the member's answer, the next meeting (through the day it happens) with its books and RSVP, later meetings, and books for later. |
| D2 | Action feedback | Member and admin actions show visible success or error feedback. |
| D3 | Manage | Admins plan meetings, run the yearly session, and reach members and backup. |
| D4 | Share links | Admins can copy the link of a session, date survey, or meeting for the group chat. |
| D5 | Stats (hidden) | No screen. The API is kept. |
| D6 | Settings | Each member's own choices. Club emails on or off, the day-before reminder on or off, the calendar subscription, and the language. Saved at once. |
| D7 | Language | English or French, for the app, emails, and calendar events. Members start with their browser's language, saved the first time they open the app signed in; until then their emails are in English. Before signing in, the app follows the browser, or the language chosen on the welcome page. Names and titles that people typed are not translated. |
| D8 | Suggestions | Members describe an idea or a problem with the app in a chat, from Settings. See below. |

### Suggestions

A member describes an idea or a problem to an AI assistant (OpenAI). An admin approves it, which creates a public GitHub issue, and Claude builds from that issue. Absent, with its pages and API, unless `OPENAI_API_KEY`, `GITHUB_TOKEN` and `GITHUB_REPOSITORY` are all set.

```text
draft ──send──> sent ──approve──> approved ──issue completed──> live
                │  ▲                 │
           ask  ▼  │ answer          └──issue closed otherwise──> declined
              question

sent or question ──decline──> declined
```

| # | Feature | Behavior |
|---|---------|-------------------|
| G1 | Chat | The page first says that messages go to OpenAI and that organizers can read the chat once it is sent. The assistant answers in the member's language and asks one short question at a time. It has no tools or club data and is not told the member's name. If it fails, the message is saved and the member can try again. |
| G2 | Summary | When the request is clear, the member sees a summary to correct or send. Only the member can send it. |
| G3 | Drafts | Saved after every message. In the app, only their author can see, continue or delete them; for anyone else they do not exist (`404`). |
| G4 | Lists | Members see their own suggestions, with any question or reason. They also see everyone's approved and live ones: title, one-line summary and status, never the author, chat or brief. |
| G5 | Review | Manage lists those waiting for a decision and links to all sent ones. The admin sees who sent it and the chat, and can edit the titles, summaries and text that become public. Edits are saved only by approving. |
| G6 | Question | Joins the chat. The member answers, checks the new summary and sends it again. Until then it also shows on their Home. |
| G7 | Decline | Needs a reason, which the member sees. |
| G8 | Approve | Asks for confirmation, and again if the text contains a member's name or an email address. The issue has the English title and summary, the text, the label `suggestion` and a hidden marker. The author and the chat are never added. If GitHub fails, the suggestion stays sent, and trying again uses the issue already made, if any. |
| G9 | Build | The admin runs `/suggestion <issue number>` in Claude Code. Claude checks where the issue came from, shows a plan, and changes nothing before the admin's OK. Then it builds, checks and opens a pull request that closes the issue. It never merges. |
| G10 | Live | The daily job checks the issues of approved suggestions, also without SMTP. Closed as completed becomes live. Closed any other way becomes declined. A GitHub error is logged and tried again the next day. |
| G11 | Limits | 2,000 characters per message. 20 messages from the member per chat, counted again after each question; the last one always gets a summary. 40 messages per member in 24 hours, not counting deleted drafts. Monthly spending is limited in the OpenAI project; once reached, suggestions are paused. |

The assistant's instructions, with a short description of the app, are in `packages/server/src/services/suggestion-assistant.ts`. Update them when what the app can do changes.

### Admin Utilities

| # | Feature | Behavior |
|---|---------|-------------------|
| U1 | Database export | Admin can download the full SQLite database file, including auth and session tables. |
| U2 | Export confirmation | The database download needs a confirmation step, valid for 60 seconds. |
| U3 | Book list export | Admin can download the book list as an Excel file from the Backup page: month, author, title, year published, pages, proposer, and status. |

## Not Implemented

Considered for v1 but not built:

- Changing your own password while signed in (use a reset link)
- Editing a user's email address

## Data Model

`packages/server/src/db/schema.ts` is the source of truth.

```text
User
  id, email UNIQUE, name, avatarUrl nullable, passwordHash nullable,
  passwordSetAt nullable, role (admin|user), active, deletedAt nullable,
  emailReminderOptOut, dayBeforeReminderOptOut, language nullable (en|fr), createdAt, updatedAt

AuthToken
  id, userId, type (invite|password-reset), tokenHash UNIQUE, expiresAt,
  consumedAt nullable, createdByUserId nullable, createdAt

Book
  id, title, author, coverUrl nullable, description nullable,
  openLibraryId nullable, status (wishlist|pipeline|reading|read),
  dateRead nullable, publishedYear nullable, pages nullable,
  plannedMonth nullable, suggestedByUserId nullable, proposedBy nullable,
  createdAt, updatedAt

Rating
  id, bookId, userId, score (1-5), createdAt, updatedAt
  UNIQUE(bookId, userId)

Comment
  id, bookId, userId, text, isPrivate, createdAt, updatedAt

BookSurvey
  id, title, maxVotes, winnerCount, closesAt (of the current stage),
  createdByUserId, status (suggesting|open|closed|tie-break-required),
  resolvedByUserId nullable,
  resolvedBookId nullable, createdAt, updatedAt

BookSurveyOption
  id, surveyId, bookId, chosen

BookSurveyVote
  id, surveyId, surveyOptionId, userId, rank, createdAt
  UNIQUE(surveyId, userId, rank)

Meeting
  id, date, time, location, bookId (older rows only),
  status (scheduled|completed|cancelled), recap nullable, createdAt, updatedAt

MeetingBook
  id, meetingId, bookId UNIQUE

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

Order
  id, title, closesAt, createdByUserId, coordinatorUserId, createdAt

OrderBook
  id, orderId, title, author, coverUrl nullable

OrderChoice
  id, orderId, orderBookId, userId
  UNIQUE(orderId, orderBookId, userId)

OrderAnswer                      # also for those who want nothing
  id, orderId, userId
  UNIQUE(orderId, userId)

Suggestion
  id, userId, status (draft|sent|question|approved|declined|live),
  brief nullable (JSON), declineReason nullable, issueNumber nullable UNIQUE,
  decidedByUserId nullable, sentAt nullable, decidedAt nullable,
  liveAt nullable, createdAt, updatedAt

SuggestionMessage
  id, suggestionId, author (member|assistant|admin), text, createdAt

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

Yearly Session
  GET    /api/book-surveys
  GET    /api/book-surveys/:id
  POST   /api/book-surveys                              # admin
  POST   /api/book-surveys/:id/suggestions
  DELETE /api/book-surveys/:id/suggestions/:optionId    # own, or admin
  PATCH  /api/book-surveys/:id/open-voting              # admin
  POST   /api/book-surveys/:id/vote                     # replaces earlier points
  PATCH  /api/book-surveys/:id/close                    # admin
  PATCH  /api/book-surveys/:id/resolve-tie              # admin

Meetings
  GET    /api/meetings
  GET    /api/meetings/:id
  GET    /api/meetings/:id/calendar.ics
  POST   /api/meetings           # admin
  PATCH  /api/meetings/:id       # admin
  DELETE /api/meetings/:id       # admin, marks as cancelled; ?notify=true emails members
  PUT    /api/meetings/:id/rsvp
  GET    /api/meetings/:id/rsvps
  PUT    /api/meetings/:id/rsvps/:userId   # admin, null status removes the answer

Date Surveys
  GET    /api/date-surveys
  GET    /api/date-surveys/:id
  POST   /api/date-surveys             # admin
  POST   /api/date-surveys/:id/vote
  PATCH  /api/date-surveys/:id/close   # admin, creates the meeting

Orders
  GET    /api/orders
  GET    /api/orders/members           # id and name of active members
  GET    /api/orders/:id
  POST   /api/orders
  PATCH  /api/orders/:id               # who started it, or admin
  DELETE /api/orders/:id               # who started it, or admin
  PUT    /api/orders/:id/choices       # replaces earlier ones; none = nothing for me

Admin actions that members may hear about take `notify: true` in the body.
The answer then has `emailed`: how many members, or null if it failed.

Dashboard and Stats
  GET    /api/dashboard
  GET    /api/calendar/:userId/:token.ics  # no sign-in, secret address
  GET    /api/settings           # your own choices
  PATCH  /api/settings
  GET    /api/stats/club
  GET    /api/stats/me

Suggestions (404 unless set up; only your own)
  GET    /api/suggestions                # also titles of approved ones
  POST   /api/suggestions                # first message
  GET    /api/suggestions/:id
  POST   /api/suggestions/:id/messages
  POST   /api/suggestions/:id/answer     # asks the assistant again
  POST   /api/suggestions/:id/send
  DELETE /api/suggestions/:id            # drafts

Suggestions (admin; never drafts)
  GET    /api/admin/suggestions
  GET    /api/admin/suggestions/:id
  POST   /api/admin/suggestions/:id/question
  POST   /api/admin/suggestions/:id/decline
  POST   /api/admin/suggestions/:id/approve   # with the text to publish

Admin Utilities
  POST   /api/admin/export-db/confirm
  GET    /api/admin/export-db
```

## Code Style

Use TypeScript everywhere in strict mode. Prefer small named exports, explicit input validation, and consistent API envelopes.

Text in the client goes through `t()`, with its French in `packages/client/src/lib/fr.ts`; the typecheck fails if it is missing there. The server answers in English and the client translates it from `serverMessages` in the same file, so add new messages there too.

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
| E2E | Playwright | Critical flows on a phone: login, invite and reset links, add book, yearly session, date survey, RSVP, book order |

Required coverage areas:

- auth and role enforcement
- deactivated/soft-deleted user access blocking
- user creation, invite links, and password reset
- yearly session suggestions, voting, closing, and tie-breaking
- date surveys
- book orders: who can start, choose, correct and delete, and the deadline
- suggestions: every change of status, who can see what, limits, and failures of OpenAI and GitHub, which no automated test calls
- ratings, public comments, and private notes
- RSVP creation and updates
- reminder recipients and duplicate protection
- notification recipients, and saving when the email fails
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
- Adding third-party integrations beyond Open Library, OpenAI and GitHub.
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
- Implement chat between members, file sharing, native mobile, multi-club support, or reading progress tracking in v1.

## Success Criteria

The v1 app is complete when all of the following are true:

1. A seeded initial admin can sign in with email and password.
2. Admin can create a member and send an invite link, and the member can set a password and sign in.
3. A member can recover access through a reset link.
4. Non-registered, deactivated, and soft-deleted users are blocked from the app.
5. Admin can add, edit, delete, and change status for books.
6. Members can suggest books while a yearly session collects suggestions.
7. Admin can run the yearly session, and the 12 books with the most points become the reading list, including after a tie.
8. Admin can schedule, edit, and cancel meetings, directly or from a date survey.
9. Members can RSVP `yes`, `no`, or `maybe` and update it until RSVPs close.
10. Reminder emails go out 7 days and 1 day before a meeting, once per member and date.
11. Home shows the next meeting, its books, and what needs an answer.
12. Admin can export the SQLite database after a confirmation step.
13. Core actions provide clear success or error feedback in the UI.
14. `npm run dev`, `npm run build`, `npm run lint`, `npm test`, and `npm run e2e` all succeed.

## Open Questions

None for v1 at this time.

## Out of Scope for V1

- Third-party SSO providers
- Chat or messaging between members
- File sharing
- Reading progress tracking
- Native mobile app
- Multi-club support
