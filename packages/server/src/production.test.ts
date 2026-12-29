import { createHmac } from 'node:crypto';
import { inspect } from 'node:util';

import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from './app.js';
import { createAuthToken } from './auth/reset-tokens.js';
import { hashPassword } from './auth/password-auth.js';
import { db } from './db/client.js';
import { meetingsTable, sessionsTable, usersTable } from './db/schema.js';
import { resetDatabase } from './db/test-cleanup.js';
import { env, findMissingSettings } from './env.js';
import * as emailService from './services/email.js';
import { getLuxembourgDateString } from './services/reminders.js';

describe('production behavior', () => {
  beforeEach(() => resetDatabase());

  afterEach(() => {
    env.nodeEnv = 'test';
    env.cronSecret = undefined;
  });

  it('blocks repeated wrong passwords but not sign-in checks or correct sign-ins', async () => {
    await db
      .insert(usersTable)
      .values({
        email: 'member@example.com',
        name: 'Member',
        passwordHash: await hashPassword('hunter22!'),
      })
      .run();
    env.nodeEnv = 'development';
    const app = createApp();
    const signIn = async (password: string) => {
      const agent = request.agent(app);
      const csrf = await agent.get('/auth/csrf');
      const response = await agent
        .post('/auth/login')
        .set('x-csrf-token', csrf.body.data.csrfToken)
        .send({ email: 'member@example.com', password });
      return response.status;
    };

    for (let i = 0; i < 50; i += 1) {
      expect((await request(app).get('/auth/me')).status).toBe(401);
    }
    for (let i = 0; i < 25; i += 1) {
      expect(await signIn('hunter22!')).toBe(200);
    }
    for (let i = 0; i < 20; i += 1) {
      expect(await signIn('wrong-pass!')).toBe(401);
    }
    expect(await signIn('wrong-pass!')).toBe(429);
    // Checking 46 passwords can take over 5 seconds on a slow Vercel build.
  }, 20_000);

  it('allows covers from other sites', async () => {
    env.nodeEnv = 'production';
    const response = await request(createApp()).get('/api/health');

    expect(response.headers['content-security-policy']).toContain(
      "img-src 'self' data: https:",
    );
  });

  it('stores no session for visitors who only read', async () => {
    const app = createApp();
    await request(app).get('/auth/me');
    await request(app).get('/api/health');

    expect(await db.$count(sessionsTable)).toBe(0);
  });

  it('keeps invites for 7 days and password resets for 24 hours', async () => {
    const user = await db
      .insert(usersTable)
      .values({ email: 'member@example.com', name: 'Member' })
      .returning()
      .get();
    const hoursLeft = async (type: 'invite' | 'password-reset') => {
      const { expiresAt } = await createAuthToken({ userId: user.id, type });
      return Math.round((Date.parse(expiresAt) - Date.now()) / 3_600_000);
    };

    expect(await hoursLeft('invite')).toBe(7 * 24);
    expect(await hoursLeft('password-reset')).toBe(24);
  });

  it('runs the daily job only with the right secret', async () => {
    await db
      .insert(sessionsTable)
      .values({ sid: 'old', sess: '{}', expire: Date.now() - 1 })
      .run();
    const app = createApp();
    const call = async (authorization?: string) => {
      const pending = request(app).get('/api/cron/keep-alive');
      if (authorization) void pending.set('Authorization', authorization);
      return (await pending).status;
    };

    expect(await call('Bearer undefined')).toBe(401);
    env.cronSecret = 'a-long-test-secret';
    expect(await call()).toBe(401);
    expect(await call('Bearer a-wrong-test-secr')).toBe(401);
    expect(await db.$count(sessionsTable)).toBe(1);
    expect(await call('Bearer a-long-test-secret')).toBe(200);
    expect(await db.$count(sessionsTable, eq(sessionsTable.sid, 'old'))).toBe(
      0,
    );
  });

  it('sends meeting reminders from the daily job, once', async () => {
    await db
      .insert(usersTable)
      .values({ email: 'member@example.com', name: 'Member' })
      .run();
    const inSevenDays = new Date(
      `${getLuxembourgDateString(new Date())}T12:00:00Z`,
    );
    inSevenDays.setUTCDate(inSevenDays.getUTCDate() + 7);
    await db
      .insert(meetingsTable)
      .values({
        date: getLuxembourgDateString(inSevenDays),
        time: '19:00',
        location: 'Library',
      })
      .run();
    env.cronSecret = 'a-long-test-secret';
    const sendSpy = vi
      .spyOn(emailService, 'sendEmail')
      .mockResolvedValue({ delivered: true, mode: 'smtp', refused: 0 });
    try {
      const app = createApp();
      for (let i = 0; i < 2; i += 1) {
        const response = await request(app)
          .get('/api/cron/keep-alive')
          .set('Authorization', 'Bearer a-long-test-secret');
        expect(response.status).toBe(200);
      }

      expect(sendSpy).toHaveBeenCalledTimes(1);
      expect(sendSpy.mock.calls[0]?.[0].to).toBe('member@example.com');
    } finally {
      sendSpy.mockRestore();
    }
  });

  it('keeps session ids out of the error log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    env.nodeEnv = 'production';
    await db.run(sql`alter table sessions rename to sessions_away`);
    try {
      const signature = createHmac('sha256', env.sessionSecret)
        .update('secret-session-id')
        .digest('base64')
        .replace(/=+$/, '');
      const response = await request(createApp())
        .get('/auth/me')
        .set(
          'Cookie',
          `connect.sid=${encodeURIComponent(`s:secret-session-id.${signature}`)}`,
        );

      expect(response.status).toBe(500);
      expect(log).toHaveBeenCalled();
      expect(inspect(log.mock.calls, { depth: 9 })).not.toContain(
        'secret-session-id',
      );
    } finally {
      await db.run(sql`alter table sessions_away rename to sessions`);
      log.mockRestore();
    }
  });

  it('names the settings that production is missing', () => {
    expect(findMissingSettings({})).toEqual([
      'DATABASE_URL',
      'SESSION_SECRET',
      'CLIENT_URL',
    ]);
    expect(
      findMissingSettings({
        DATABASE_URL: 'libsql://club.turso.io',
        SESSION_SECRET: 'x',
        CLIENT_URL: 'https://club.example',
        VERCEL: '1',
      }),
    ).toEqual(['DATABASE_AUTH_TOKEN', 'CRON_SECRET']);
    expect(
      findMissingSettings({
        DATABASE_URL: '/data/book-club.db',
        SESSION_SECRET: 'x',
        CLIENT_URL: 'http://localhost:3000',
      }),
    ).toEqual([]);
    expect(
      findMissingSettings({
        TURSO_DATABASE_URL: 'libsql://club.turso.io',
        TURSO_AUTH_TOKEN: 'x',
        SESSION_SECRET: 'x',
        CLIENT_URL: 'https://club.example',
      }),
    ).toEqual([]);
  });
});
