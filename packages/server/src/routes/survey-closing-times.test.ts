import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client.js';
import { usersTable } from '../db/schema.js';
import { resetDatabase } from '../db/test-cleanup.js';
import { dateSurveysRouter } from './date-surveys.js';

describe('survey closing times', () => {
  let app: express.Express;

  beforeEach(async () => {
    await resetDatabase();
    const user = await db
      .insert(usersTable)
      .values({ email: 'admin@example.com', name: 'Admin', role: 'admin' })
      .returning()
      .get();
    app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      Object.assign(req, { isAuthenticated: () => true, user });
      next();
    });
    app.use('/date-surveys', dateSurveysRouter);
  });

  const create = (closesAt: string) =>
    request(app)
      .post('/date-surveys')
      .send({
        title: 'When',
        closesAt,
        dates: ['2099-02-01', '2099-02-02'],
        time: '19:00',
        location: 'Cafe',
      });

  // Writes a moment as a clock two hours ahead of UTC would show it.
  const inSummerTime = (timestamp: number) =>
    new Date(timestamp + 2 * 3_600_000).toISOString().replace('Z', '+02:00');

  it('rejects a time without a zone', async () => {
    expect((await create('2099-01-01T20:00')).status).toBe(422);
  });

  it.each([
    [-1, 422],
    [1, 201],
  ])(
    'closes at the exact moment, whatever the zone (%i min: %i)',
    async (minutes, status) => {
      const survey = (await create(inSummerTime(Date.now() + minutes * 60_000)))
        .body.data;
      const vote = await request(app)
        .post(`/date-surveys/${survey.id}/vote`)
        .send({ optionIds: [survey.options[0].id] });

      expect(vote.status).toBe(status);
    },
  );
});
