import { eq } from 'drizzle-orm';
import type { SessionData } from 'express-session';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { createApp } from '../app.js';
import { db } from '../db/client.js';
import { sessionsTable, usersTable } from '../db/schema.js';
import { resetDatabase } from '../db/test-cleanup.js';
import { hashPassword } from './password-auth.js';
import { DatabaseSessionStore } from './session-store.js';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('sessions', () => {
  beforeEach(() => resetDatabase());

  it('ignores an expired session', async () => {
    await db
      .insert(sessionsTable)
      .values([
        { sid: 'old', sess: '{}', expire: Date.now() - 1 },
        { sid: 'current', sess: '{}', expire: Date.now() + DAY_MS },
      ])
      .run();
    const store = new DatabaseSessionStore();
    const get = (sid: string) =>
      new Promise<SessionData | null | undefined>((resolve, reject) =>
        store.get(sid, (error, data) =>
          error ? reject(error as Error) : resolve(data),
        ),
      );

    expect(await get('old')).toBeNull();
    expect(await get('current')).toEqual({});
  });

  it('keeps members signed in for 30 days and removes expired sessions at sign-in', async () => {
    await db
      .insert(usersTable)
      .values({
        email: 'member@example.com',
        name: 'Member',
        passwordHash: await hashPassword('hunter22!'),
      })
      .run();
    await db
      .insert(sessionsTable)
      .values({ sid: 'old', sess: '{}', expire: Date.now() - 1 })
      .run();
    const agent = request.agent(createApp());
    const csrf = await agent.get('/auth/csrf');

    const response = await agent
      .post('/auth/login')
      .set('x-csrf-token', csrf.body.data.csrfToken)
      .send({ email: 'member@example.com', password: 'hunter22!' });

    const cookie = String(response.headers['set-cookie']);
    const expires = Date.parse(/Expires=([^;]+)/.exec(cookie)![1]!);
    expect(Math.round((expires - Date.now()) / DAY_MS)).toBe(30);
    expect(await db.$count(sessionsTable, eq(sessionsTable.sid, 'old'))).toBe(
      0,
    );
  });
});
