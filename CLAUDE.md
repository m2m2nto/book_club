# Commands

- Install: `npm install`
- Check work: `npm run lint && npm run build && npm test`
- Typecheck only: `npm run typecheck` (a `Stop` hook in `.claude/settings.local.json` also runs it)
- One server test: `npm run test --workspace @book-club/server -- src/routes/books.test.ts`

# Gotchas

- `vercel deploy --prod` publishes the current folder and migrates the live database, whatever the branch. See "Production" in `README.md`. Keep `.vercelignore`.
- Tests and the e2e seed erase their database. They use `packages/server/data/test.db` and `e2e.db`; `resetDatabase()` refuses any other file. Keep that guard.
- `npm run e2e` starts its own servers and fails if ports 3000 or 5173 are in use.
- `tasks/plan.md` phase 2 describes Google login. It was replaced by email/password.
- `SPEC.md` describes the app as built. Update it with any behavior change.
