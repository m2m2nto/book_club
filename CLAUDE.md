# Commands

- Install: `npm install` (after changing Node version: `npm rebuild better-sqlite3`)
- Check work: `npm run lint && npm run build && npm test`
- Typecheck only: `npm run typecheck` (a `Stop` hook in `.claude/settings.local.json` also runs it)
- One server test: `npm run test --workspace @book-club/server -- src/routes/books.test.ts`

# Gotchas

- Tests and the e2e seed erase their database. They use `packages/server/data/test.db` and `e2e.db`; `resetDatabase()` refuses any other file. Keep that guard.
- `npm run e2e` kills whatever is on ports 3000 and 5173.
- `tasks/plan.md` phase 2 describes Google login. It was replaced by email/password.
- `SPEC.md` is the simplified v1 target. The code still has email, reminders, stats, ranked surveys and date surveys, which the spec defers. Ask before removing or extending them.
