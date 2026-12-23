import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { createClient } from '@libsql/client';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { createAuthToken } from '../auth/reset-tokens.js';
import { sessionMiddleware } from '../auth/session.js';
import { db } from '../db/client.js';
import { resetDatabase } from '../db/test-cleanup.js';
import { authTokensTable, sessionsTable, usersTable } from '../db/schema.js';
import { adminRouter } from './admin.js';

const createApp = (user: Express.User) => {
  const app = express();
  app.use(express.json());
  app.use(sessionMiddleware);
  app.use((req, _res, next) => {
    const request = req as typeof req & { user: Express.User };
    const isAuthenticated = function (
      this: typeof req,
    ): this is typeof req & { user: Express.User } {
      return true;
    };
    request.isAuthenticated = isAuthenticated;
    request.user = user;
    next();
  });
  app.use('/api/admin', adminRouter);
  return app;
};

describe('adminRouter', () => {
  beforeEach(() => resetDatabase());

  it('exports the database file for admins after confirmation', async () => {
    const [admin] = await db
      .insert(usersTable)
      .values([
        {
          email: 'admin@example.com',
          name: 'Admin',
          role: 'admin',
          active: true,
        },
      ])
      .returning()
      .all();

    const agent = request.agent(createApp({ ...admin! }));

    const unconfirmedResponse = await agent.get('/api/admin/export-db');
    expect(unconfirmedResponse.status).toBe(403);

    const confirmationResponse = await agent
      .post('/api/admin/export-db/confirm')
      .send({ confirmed: true });

    expect(confirmationResponse.status).toBe(200);
    expect(confirmationResponse.body.data.downloadUrl).toContain(
      '/api/admin/export-db?token=',
    );

    await createAuthToken({ userId: admin!.id, type: 'invite' });

    const response = await agent
      .get(confirmationResponse.body.data.downloadUrl)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(response.status).toBe(200);
    expect(response.headers['content-disposition']).toContain('.db');

    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'export-test-'));
    const file = path.join(directory, 'export.db');
    fs.writeFileSync(file, response.body as Buffer);
    const exported = createClient({ url: pathToFileURL(file).href });
    const countRows = async (table: string) =>
      (await exported.execute(`select count(*) as n from ${table}`)).rows[0]!.n;

    expect(await countRows('users')).toBe(1);
    expect(await countRows('meetings')).toBe(0);
    expect(await countRows('__drizzle_migrations')).toBeGreaterThan(0);
    expect(await db.$count(sessionsTable)).toBeGreaterThan(0);
    expect(await countRows('sessions')).toBe(0);
    expect(await db.$count(authTokensTable)).toBe(1);
    expect(await countRows('auth_tokens')).toBe(0);

    exported.close();
    fs.rmSync(directory, { recursive: true });
  });
});
