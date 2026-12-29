// Compiles the Vercel function file by file, as Vercel does, and starts it with
// production settings. Some mistakes only show there: importing a value from
// the shared package (its exports point to .ts), or loading libSQL's native
// file, which Vercel leaves out.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'node_modules/.cache/check-function');

fs.rmSync(out, { recursive: true, force: true });
execFileSync(
  path.join(root, 'node_modules/.bin/tsc'),
  [
    ...['--outDir', out, '--rootDir', root, '--noCheck', '--skipLibCheck'],
    ...['--target', 'es2022', '--module', 'esnext'],
    ...['--moduleResolution', 'bundler', '--esModuleInterop'],
    path.join(root, 'api/index.ts'),
  ],
  { stdio: 'inherit' },
);
fs.writeFileSync(path.join(out, 'package.json'), '{"type":"module"}');
// Packages that npm installed for the server only.
fs.symlinkSync(
  path.join(root, 'packages/server/node_modules'),
  path.join(out, 'packages/server/node_modules'),
);

const start = `
  import { registerHooks } from 'node:module';
  registerHooks({
    resolve(specifier, context, next) {
      if (/^(libsql|@libsql\\/(darwin|linux|win32)-.*)$/.test(specifier)) {
        throw new Error('Vercel has no native libSQL file: ' + specifier);
      }
      return next(specifier, context);
    },
  });
  const { default: app } = await import('./api/index.js');
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  for (const [url, expected] of [
    ['/api/health', 200],
    ['/api/books', 401],
    ['/api/cron/keep-alive', 401],
  ]) {
    const { status } = await fetch(base + url);
    if (status !== expected) {
      throw new Error(url + ' answered ' + status + ', expected ' + expected);
    }
  }
  process.exit(0);
`;
const result = spawnSync(
  process.execPath,
  ['--no-strip-types', '--input-type=module', '--eval', start],
  {
    cwd: out,
    stdio: 'inherit',
    timeout: 30_000,
    env: {
      PATH: process.env.PATH,
      NODE_ENV: 'production',
      VERCEL: '1',
      // Nothing here reaches a database: this address does not exist.
      TURSO_DATABASE_URL: 'libsql://check.invalid',
      TURSO_AUTH_TOKEN: 'check',
      SESSION_SECRET: 'check',
      CRON_SECRET: 'check',
      CLIENT_URL: 'https://check.invalid',
    },
  },
);
if (result.status !== 0) {
  console.error('The Vercel function does not start.');
  process.exit(1);
}
console.log('The Vercel function starts and answers.');
