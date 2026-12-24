import { spawnSync } from 'node:child_process';

// Runs at the end of a Vercel build. Only a production build may change the
// production database; a failure here stops the deployment.
if (process.env.VERCEL_ENV !== 'production') {
  console.log('Not a production build: skipped database migrations.');
  process.exit(0);
}

if (!process.env.DATABASE_URL && !process.env.TURSO_DATABASE_URL) {
  console.error(
    'DATABASE_URL or TURSO_DATABASE_URL is required for a production build.',
  );
  process.exit(1);
}

const result = spawnSync('npm', ['run', 'db:migrate'], { stdio: 'inherit' });
process.exit(result.status ?? 1);
