// Settings that live in several files and broke when one of them was wrong or
// out of step. Run with `npm run check:repo`.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

const root = path.resolve(import.meta.dirname, '..');
const read = (file: string) => fs.readFileSync(path.join(root, file), 'utf8');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'book-club-check-'));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));

it('uses one Node version everywhere', () => {
  const major = read('.nvmrc').trim();
  const pkg = JSON.parse(read('package.json'));
  const server = JSON.parse(read('packages/server/package.json'));
  const images = [...read('Dockerfile').matchAll(/^FROM node:(\d+)/gm)];

  assert.equal(pkg.engines.node, `${major}.x`);
  assert.match(
    server.devDependencies['@types/node'],
    RegExp(`^\\^${major}\\.`),
  );
  assert.ok(images.length);
  for (const [, image] of images) assert.equal(image, major);
});

it('installs packages from the public registry only', () => {
  const { packages } = JSON.parse(read('package-lock.json')) as {
    packages: Record<string, { resolved?: string; link?: boolean }>;
  };
  const elsewhere = Object.values(packages).filter(
    ({ resolved, link }) =>
      resolved && !link && !resolved.startsWith('https://registry.npmjs.org/'),
  );

  assert.deepEqual(elsewhere, []);
  assert.match(read('.npmrc'), /^registry=https:\/\/registry\.npmjs\.org\/$/m);
});

it('keeps secrets and local databases out of Vercel uploads', () => {
  // .vercelignore works like .gitignore, so let git say what it matches.
  execFileSync('git', ['init', '--quiet', scratch]);
  fs.copyFileSync(
    path.join(root, '.vercelignore'),
    path.join(scratch, '.gitignore'),
  );
  const isIgnored = (file: string) => {
    try {
      execFileSync('git', ['check-ignore', '--quiet', file], { cwd: scratch });
      return true;
    } catch {
      return false;
    }
  };

  for (const file of [
    '.env',
    '.env.local',
    'packages/server/.env',
    'packages/server/.env.production',
    'packages/server/data/book-club.db',
    'packages/server/data/book-club.db-wal',
    '.claude/settings.local.json',
  ]) {
    assert.ok(isIgnored(file), `${file} would be uploaded`);
  }
  // The build needs these.
  for (const file of ['api/index.ts', 'vercel.json', 'package-lock.json']) {
    assert.ok(!isIgnored(file), `${file} would be missing`);
  }
});

it('keeps secrets and local databases out of the Docker image', () => {
  const ignored = read('.dockerignore').split('\n');
  for (const pattern of ['**/.env', '**/.env.*', 'packages/server/data']) {
    assert.ok(ignored.includes(pattern), `.dockerignore needs ${pattern}`);
  }
});

describe('settings', () => {
  const names = [
    ...new Set(
      [
        ...read('packages/server/src/env.ts').matchAll(
          /\b(?:process\.env|settings)\.([A-Z][A-Z_]+)/g,
        ),
      ].map((match) => match[1]!),
    ),
  ];
  const compose = read('docker-compose.yml');
  const composeValue = (name: string) =>
    new RegExp(`^\\s+- ${name}=(.*)$`, 'm').exec(compose)?.[1];

  it('are all passed on by docker-compose.yml', () => {
    const notForDocker = [
      'DATABASE_AUTH_TOKEN',
      'TURSO_DATABASE_URL',
      'TURSO_AUTH_TOKEN',
      'CRON_SECRET',
      'VERCEL',
      'ENABLE_TEST_AUTH',
      // Has a default.
      'ADMIN_NAME',
    ];
    assert.ok(names.includes('SMTP_HOST'), 'could not read env.ts');
    assert.deepEqual(
      names.filter(
        (name) =>
          !notForDocker.includes(name) && composeValue(name) === undefined,
      ),
      [],
    );
  });

  it('are all in .env.example', () => {
    const example = read('.env.example');
    assert.deepEqual(
      // Vercel sets this one itself.
      names.filter((name) => name !== 'VERCEL' && !example.includes(name)),
      [],
    );
  });

  it('have no default for a secret in docker-compose.yml', () => {
    for (const [, name, value] of compose.matchAll(
      /^\s+- (\w*(?:SECRET|PASS|PASSWORD|TOKEN))=(.*)$/gm,
    )) {
      // Required, or empty when the feature is off.
      assert.ok(
        value === `\${${name}:?required}` || value === `\${${name}:-}`,
        `${name} must not have a default: ${value}`,
      );
    }
    assert.equal(composeValue('SESSION_SECRET'), '${SESSION_SECRET:?required}');
    assert.equal(composeValue('ADMIN_PASSWORD'), '${ADMIN_PASSWORD:?required}');
  });
});

describe('vercel.json', () => {
  const vercel = JSON.parse(read('vercel.json')) as {
    rewrites: Array<{ source: string; destination: string }>;
    headers: Array<{ headers: Array<{ key: string; value: string }> }>;
    crons: Array<{ path: string }>;
  };
  // Vercel uses the first rewrite that matches, after looking for a file.
  const destination = (url: string) =>
    vercel.rewrites.find(({ source }) => new RegExp(`^${source}$`).test(url))
      ?.destination;

  it('sends each address to the right place', () => {
    assert.equal(destination('/api/books/1'), '/api');
    assert.equal(destination('/auth/login'), '/api');
    assert.equal(destination('/'), '/index.html');
    assert.equal(destination('/books/12'), '/index.html');
    // After a deployment, a browser may still ask for an old script. Answering
    // with a web page leaves the screen blank.
    assert.equal(destination('/assets/index-old.js'), undefined);
  });

  it('matches what the server sends and answers', async () => {
    Object.assign(process.env, {
      NODE_ENV: 'production',
      DATABASE_URL: path.join(scratch, 'check.db'),
      SESSION_SECRET: 'check',
      CLIENT_URL: 'http://localhost',
      ENABLE_TEST_AUTH: 'true',
    });
    const { createApp } = await import('../packages/server/src/app.js');
    const server = createApp().listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    try {
      const rules = (policy: string | null | undefined) =>
        (policy ?? '').split(';').map((rule) => rule.trim());
      const { headers } = await fetch(`${base}/api/health`);
      assert.deepEqual(
        rules(
          vercel.headers[0]?.headers.find(
            ({ key }) => key === 'Content-Security-Policy',
          )?.value,
        ).sort(),
        rules(headers.get('content-security-policy')).sort(),
      );

      // Signing in without a password stays off, whatever the settings say.
      const testLogin = await fetch(
        `${base}/auth/test-login?email=a@b.example`,
      );
      assert.equal(testLogin.status, 404);

      assert.ok(vercel.crons.length);
      for (const cron of vercel.crons) {
        assert.equal(destination(cron.path), '/api');
        // Refused without the secret, so the address exists.
        assert.equal((await fetch(base + cron.path)).status, 401, cron.path);
      }
    } finally {
      server.close();
    }
  });
});
