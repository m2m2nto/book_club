import fs from 'node:fs';
import path from 'node:path';

import { defineConfig } from 'vite';

// Serves the built client to the browser tests the way Vercel does, with the
// headers from vercel.json. The development server hides what a stricter
// security policy or the build itself breaks.
const vercel = JSON.parse(
  fs.readFileSync(
    path.resolve(import.meta.dirname, '../../vercel.json'),
    'utf8',
  ),
) as { headers: Array<{ headers: Array<{ key: string; value: string }> }> };
const target = 'http://127.0.0.1:3000';

export default defineConfig({
  preview: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api': target, '/auth': target },
    headers: Object.fromEntries(
      vercel.headers
        .flatMap(({ headers }) => headers)
        .map(({ key, value }) => [key, value]),
    ),
  },
});
