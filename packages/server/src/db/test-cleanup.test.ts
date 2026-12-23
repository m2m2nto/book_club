import { afterEach, describe, expect, it, vi } from 'vitest';

import { env } from '../env.js';

describe('resetDatabase', () => {
  const original = env.databaseUrl;

  afterEach(() => {
    env.databaseUrl = original;
    vi.resetModules();
  });

  it.each([
    'libsql://club.turso.io/test.db',
    'https://club.turso.io/e2e.db',
    '/tmp/book-club-guard/book-club.db',
  ])('refuses to erase %s', async (databaseUrl) => {
    vi.resetModules();
    const { env: freshEnv } = await import('../env.js');
    freshEnv.databaseUrl = databaseUrl;
    const { resetDatabase } = await import('./test-cleanup.js');

    await expect(resetDatabase()).rejects.toThrow('Refusing to erase');
  });
});
