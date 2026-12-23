import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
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
      },
    },
    {
      command:
        'npm run dev --workspace @book-club/client -- --host 127.0.0.1 --port 5173 --strictPort',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: false,
    },
  ],
});
