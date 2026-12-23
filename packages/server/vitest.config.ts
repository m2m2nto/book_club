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
    // Tests erase their database, so never let them inherit DATABASE_URL.
    env: { DATABASE_URL: path.resolve(__dirname, 'data/test.db') },
  },
});
