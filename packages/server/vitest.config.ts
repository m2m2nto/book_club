import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    fileParallelism: false,
    globalSetup: ['./src/db/test-global-setup.ts'],
    setupFiles: ['./src/test-setup.ts'],
    // Tests erase their database, so never let them inherit DATABASE_URL. The
    // rest keeps production settings out when tests run in a Vercel build.
    env: {
      DATABASE_URL: path.resolve(__dirname, 'data/test.db'),
      DATABASE_AUTH_TOKEN: '',
      NODE_ENV: 'test',
      CLIENT_URL: 'http://localhost:5173',
      SMTP_HOST: '',
      CRON_SECRET: '',
    },
  },
});
