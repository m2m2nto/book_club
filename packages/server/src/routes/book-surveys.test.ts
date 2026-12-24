import { eq } from 'drizzle-orm';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client.js';
import { bookSurveysTable, booksTable, usersTable } from '../db/schema.js';
import { resetDatabase } from '../db/test-cleanup.js';
import { bookSurveysRouter, countWinners } from './book-surveys.js';

const createApp = (user: Express.User) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { isAuthenticated: () => true, user });
    next();
  });
  app.use('/sessions', bookSurveysRouter);
  return app;
};

const inOneHour = () => new Date(Date.now() + 3_600_000).toISOString();
const anHourAgo = () => new Date(Date.now() - 3_600_000).toISOString();

describe('countWinners', () => {
  const options = (...scores: number[]) =>
    scores.map((score, index) => ({ bookId: index + 1, score }));

  it('takes every book when there are not more than places', () => {
    expect(countWinners(options(2, 0), 2)).toEqual({
      winners: [1, 2],
      tied: [],
      seats: 0,
    });
  });

  it('takes the most voted books', () => {
    expect(countWinners(options(1, 5, 3), 2).winners).toEqual([2, 3]);
  });

  it('reports only the books tied for the last places', () => {
    expect(countWinners(options(5, 2, 2, 2, 1), 3)).toEqual({
      winners: [1],
      tied: [2, 3, 4],
      seats: 2,
    });
  });
});

describe('yearly session', () => {
  let admin: ReturnType<typeof createApp>;
  let member: ReturnType<typeof createApp>;
  let other: ReturnType<typeof createApp>;

  beforeEach(async () => {
    await resetDatabase();
    const users = await db
      .insert(usersTable)
      .values([
        { email: 'admin@example.com', name: 'Admin', role: 'admin' },
        { email: 'member@example.com', name: 'Member' },
        { email: 'other@example.com', name: 'Other' },
      ])
      .returning()
      .all();
    [admin, member, other] = users.map(createApp) as [
      typeof admin,
      typeof admin,
      typeof admin,
    ];
  });

  const start = async () =>
    (
      await request(admin)
        .post('/sessions')
        .send({ title: '2027 reading list', closesAt: inOneHour() })
    ).body.data.id as number;
  const suggest = (app: typeof admin, id: number, title: string) =>
    request(app)
      .post(`/sessions/${id}/suggestions`)
      .send({ title, author: 'Author' });
  const openVoting = (id: number, closesAt = inOneHour()) =>
    request(admin).patch(`/sessions/${id}/open-voting`).send({ closesAt });
  const vote = (app: typeof admin, id: number, optionIds: number[]) =>
    request(app).post(`/sessions/${id}/vote`).send({ optionIds });
  const startWithBooks = async (count: number) => {
    const id = await start();
    for (let index = 0; index < count; index += 1) {
      await suggest(member, id, `Book ${String(index).padStart(2, '0')}`);
    }
    const session = (await openVoting(id)).body.data;
    return {
      id,
      optionIds: session.options.map((o: { id: number }) => o.id) as number[],
    };
  };

  it('allows one session at a time, started by the admin', async () => {
    expect(
      (
        await request(member)
          .post('/sessions')
          .send({ title: 'Mine', closesAt: inOneHour() })
      ).status,
    ).toBe(403);
    await start();
    const second = await request(admin)
      .post('/sessions')
      .send({ title: 'Again', closesAt: inOneHour() });
    expect(second.body.error.code).toBe('SESSION_ACTIVE');
  });

  it('collects each suggestion once and only before voting', async () => {
    const id = await start();
    expect((await suggest(member, id, 'Dune')).status).toBe(201);
    expect((await suggest(other, id, 'dune')).body.error.code).toBe(
      'ALREADY_SUGGESTED',
    );
    await db
      .insert(booksTable)
      .values({ title: 'Emma', author: 'Author', status: 'read' })
      .run();
    expect((await suggest(other, id, 'Emma')).body.error.code).toBe(
      'ALREADY_CHOSEN',
    );

    await openVoting(id);
    expect((await suggest(member, id, 'Late')).body.error.code).toBe(
      'SUGGESTIONS_CLOSED',
    );
  });

  it('stops member suggestions at the deadline', async () => {
    const id = await start();
    await db.update(bookSurveysTable).set({ closesAt: anHourAgo() }).run();

    expect((await suggest(member, id, 'Dune')).status).toBe(422);
    expect((await suggest(admin, id, 'Dune')).status).toBe(201);
  });

  it('lets members remove only their own suggestions', async () => {
    const id = await start();
    const session = (await suggest(member, id, 'Dune')).body.data;
    const path = `/sessions/${id}/suggestions/${session.options[0].id}`;

    expect((await request(other).delete(path)).status).toBe(403);
    expect((await request(member).delete(path)).body.data.options).toEqual([]);
    // A book suggested again is not saved twice.
    await suggest(other, id, 'Dune');
    expect(await db.$count(booksTable)).toBe(1);
  });

  it('needs a suggestion before voting opens', async () => {
    const id = await start();
    expect((await openVoting(id)).body.error.code).toBe('NO_SUGGESTIONS');
  });

  it('replaces picks until voting closes and hides scores meanwhile', async () => {
    const { id, optionIds } = await startWithBooks(4);
    await vote(member, id, [optionIds[0]!, optionIds[1]!]);
    const changed = await vote(member, id, [optionIds[2]!]);

    expect(changed.status).toBe(201);
    expect(changed.body.data.myOptionIds).toEqual([optionIds[2]]);
    expect(changed.body.data.voterCount).toBe(1);
    expect(changed.body.data.votes).toBeUndefined();
    const adminView = (await request(admin).get(`/sessions/${id}`)).body.data;
    expect(adminView.options.map((o: { score: null }) => o.score)).toEqual([
      null,
      null,
      null,
      null,
    ]);

    await db.update(bookSurveysTable).set({ closesAt: anHourAgo() }).run();
    expect((await vote(member, id, [optionIds[0]!])).body.error.code).toBe(
      'SURVEY_CLOSED',
    );
  });

  it('rejects too many, repeated or unknown picks', async () => {
    const { id, optionIds } = await startWithBooks(4);

    expect((await vote(member, id, optionIds)).status).toBe(422);
    expect(
      (await vote(member, id, [optionIds[0]!, optionIds[0]!])).status,
    ).toBe(422);
    expect((await vote(member, id, [999_999])).status).toBe(422);
  });

  it('puts the 12 most voted books on the list after a tie is settled', async () => {
    const { id, optionIds } = await startWithBooks(14);
    await vote(member, id, optionIds.slice(11, 14));

    const closed = (await request(admin).patch(`/sessions/${id}/close`)).body
      .data;
    expect(closed.status).toBe('tie-break-required');
    expect(closed.tieBreak.seats).toBe(9);
    expect(closed.tieBreak.bookIds).toHaveLength(11);

    const settle = (bookIds: number[]) =>
      request(admin).patch(`/sessions/${id}/resolve-tie`).send({ bookIds });
    expect((await settle(closed.tieBreak.bookIds.slice(0, 8))).status).toBe(
      422,
    );
    const settled = (await settle(closed.tieBreak.bookIds.slice(0, 9))).body
      .data;

    expect(settled.status).toBe('closed');
    const chosen = settled.options.filter((o: { chosen: boolean }) => o.chosen);
    expect(chosen).toHaveLength(12);
    expect(
      chosen
        .slice(0, 3)
        .map((o: { id: number }) => o.id)
        .sort(),
    ).toEqual(optionIds.slice(11, 14).sort());
    expect(await db.$count(booksTable, eq(booksTable.status, 'pipeline'))).toBe(
      12,
    );
    expect((await request(admin).patch(`/sessions/${id}/close`)).status).toBe(
      422,
    );
  });
});
