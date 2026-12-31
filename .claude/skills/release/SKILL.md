---
name: release
description: Merge the current branch's pull request, which deploys to production and migrates the live database, then check the live site.
disable-model-invocation: true
---

Release the current branch. Merging to `main` deploys it and applies new migrations to the live database. Going back to an earlier deployment does not undo a migration.

Stop and tell the user if any step fails. Do not work around it.

1. **Check the branch.** It is not `main`, `git status` is clean, and after `git fetch origin` its last commit is the head of an open pull request into `main`. Note that commit.
2. **Check it works.** Run `gh pr checks --watch`. Every check must pass. If they have not started yet, wait and try again.
3. **Look for migrations.** Run `git diff --name-status origin/main...HEAD -- packages/server/src/db/migrations`.
   - Only new `.sql` files and additions to `meta/_journal.json` are fine. If an existing `.sql` file was changed or removed, stop: the live database has already run it.
   - If there are new ones, say in plain words what each does to existing data. Then ask the user to download a fresh export from the app, and wait until they confirm they have it. Never skip this, and do not offer to download it for them: it holds members' details and password hashes.
4. **Merge.** Run `gh pr merge --merge --match-head-commit <commit from step 1>`.
5. **Wait for the deployment.** Get the merge commit with `gh pr view --json mergeCommit`, then check `gh api repos/{owner}/{repo}/commits/<merge commit>/status` until the `Vercel` status is no longer pending. If it failed, the build may have stopped before or after the migration, so read the build log before suggesting a fix. Also run `gh pr view --json closingIssuesReferences`, and reopen each issue listed there that has the label `suggestion` with `gh issue reopen <number>`: the daily job tells its member that it is live once it is closed.
6. **Check the live site.** At https://clubdelecture-sigma.vercel.app, `/api/health` must answer 200 with `"status":"ok"`, and `/` must answer 200. Then look for errors with `npx vercel@latest logs --environment production --since 30m`. The health check does not use the database, so also ask the user to sign in and open a page. If the site does not work because of this release, reopen the issues as in step 5.
7. **Report** what went live, any migrations applied, and the result of each check. Leave the branches as they are.
