import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from './client.js';
import { authTokensTable, usersTable } from './schema.js';
import { resetDatabase } from './test-cleanup.js';

describe('password auth schema', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('stores password hashes on users without storing a plaintext password column', async () => {
    const user = await db
      .insert(usersTable)
      .values({
        email: 'member@example.com',
        name: 'Member',
        passwordHash: 'hashed-secret',
        passwordSetAt: '2026-04-17T10:00:00.000Z',
      })
      .returning()
      .get();

    expect(user.passwordHash).toBe('hashed-secret');
    expect('password' in user).toBe(false);
  });

  it('enforces unique token hashes for auth tokens', async () => {
    const user = await db
      .insert(usersTable)
      .values({
        email: 'member@example.com',
        name: 'Member',
      })
      .returning()
      .get();

    await db
      .insert(authTokensTable)
      .values({
        userId: user.id,
        type: 'invite',
        tokenHash: 'token-hash',
        expiresAt: '2099-12-31T00:00:00.000Z',
      })
      .run();

    await expect(async () => {
      await db
        .insert(authTokensTable)
        .values({
          userId: user.id,
          type: 'password-reset',
          tokenHash: 'token-hash',
          expiresAt: '2099-12-31T00:00:00.000Z',
        })
        .run();
    }).rejects.toThrow();
  });

  it('supports consuming a token exactly once at the data layer', async () => {
    const user = await db
      .insert(usersTable)
      .values({
        email: 'member@example.com',
        name: 'Member',
      })
      .returning()
      .get();

    const token = await db
      .insert(authTokensTable)
      .values({
        userId: user.id,
        type: 'invite',
        tokenHash: 'consume-me',
        expiresAt: '2099-12-31T00:00:00.000Z',
      })
      .returning()
      .get();

    await db
      .update(authTokensTable)
      .set({ consumedAt: '2026-04-17T12:00:00.000Z' })
      .where(eq(authTokensTable.id, token.id))
      .run();

    const consumed = await db
      .select()
      .from(authTokensTable)
      .where(eq(authTokensTable.id, token.id))
      .get();

    expect(consumed?.consumedAt).toBe('2026-04-17T12:00:00.000Z');
  });
});
