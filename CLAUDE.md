# Commands

- Install: `npm install`
- Check work: `npm run check` (all of CI except Docker and the extra time zones; for a quick check, `npm run lint && npm run typecheck && npm test`)
- Typecheck only: `npm run typecheck` (a `Stop` hook in `.claude/settings.local.json` also runs it)
- One server test: `npm run test --workspace @book-club/server -- src/routes/books.test.ts`

# Gotchas

- Pushing or merging to `main` deploys to production and migrates the live database.
- `vercel deploy --prod` publishes the current folder and migrates the live database, whatever the branch. See "Production" in `README.md`. Keep `.vercelignore`.
- Tests and the e2e seed erase their database. They use `packages/server/data/test.db` and `e2e.db`; `resetDatabase()` refuses any other file. Keep that guard.
- `npm run e2e` builds the client, starts its own servers and fails if ports 3000 or 5173 are in use.
- `e2e/layout.spec.ts` measures every page in both languages. Add new pages and new page states there; a new route fails until you do.
- CI does not gate deployments: the Vercel build skips the browser, `check:repo` and Docker checks. Merge only when the GitHub checks pass, and run `npm run check` before deploying by hand.
- `tasks/plan.md` phase 2 describes Google login. It was replaced by email/password.
- `SPEC.md` describes the app as built. Update it with any behavior change.
