import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  // The tests share one database.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: 'http://127.0.0.1:5173',
    headless: true,
  },
  webServer: [
    {
      command:
        'npm run db:migrate && npm run db:seed:e2e --workspace @book-club/server && npm run dev --workspace @book-club/server',
      url: 'http://127.0.0.1:3000/api/health',
      reuseExistingServer: false,
      env: {
        // The seed erases its database, so never use the development one.
        DATABASE_URL: './data/e2e.db',
        NODE_ENV: 'test',
        ENABLE_TEST_AUTH: 'true',
        CLIENT_URL: 'http://127.0.0.1:5173',
        PORT: '3000',
        // Turns suggestions on. No request leaves this computer.
        OPENAI_API_KEY: 'fake',
        GITHUB_TOKEN: 'fake',
        GITHUB_REPOSITORY: 'fake/fake',
        NODE_OPTIONS: `--import=${pathToFileURL(path.resolve('e2e/fake-services.mjs')).href}`,
      },
    },
    {
      command:
        'npm run build --workspace @book-club/client && npm exec --workspace @book-club/client -- vite preview --config vite.e2e.config.ts',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
