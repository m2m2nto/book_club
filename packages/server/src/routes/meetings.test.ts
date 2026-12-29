import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client.js';
import { resetDatabase } from '../db/test-cleanup.js';
import { booksTable, usersTable } from '../db/schema.js';
import { dateSurveysRouter } from './date-surveys.js';
import { meetingsRouter } from './meetings.js';

const createApp = (user: Express.User) => {
  const app = express();
  app.use(express.json());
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
  app.use('/api/meetings', meetingsRouter);
  app.use('/api/date-surveys', dateSurveysRouter);
  return app;
};

describe('meetings and date surveys', () => {
  let adminUser: Express.User;
  let memberUser: Express.User;
  let memberTwo: Express.User;
  let bookId: number;

  beforeEach(async () => {
    await resetDatabase();

    const insertedUsers = await db
      .insert(usersTable)
      .values([
        {
          email: 'admin@example.com',
          name: 'Admin',
          role: 'admin',
          active: true,
        },
        {
          email: 'member@example.com',
          name: 'Member',
          role: 'user',
          active: true,
        },
        {
          email: 'member2@example.com',
          name: 'Member Two',
          role: 'user',
          active: true,
        },
      ])
      .returning()
      .all();

    adminUser = { ...insertedUsers[0]! };
    memberUser = { ...insertedUsers[1]! };
    memberTwo = { ...insertedUsers[2]! };

    const book = await db
      .insert(booksTable)
      .values({
        title: 'Dune',
        author: 'Frank Herbert',
        status: 'pipeline',
        suggestedByUserId: adminUser.id,
      })
      .returning()
      .get();
    bookId = book.id;
  });

  it('supports meeting CRUD and RSVP flow', async () => {
    const adminApp = createApp(adminUser);
    const memberApp = createApp(memberUser);

    const createResponse = await request(adminApp)
      .post('/api/meetings')
      .send({
        date: '2099-12-01',
        time: '19:30',
        location: 'Library Room',
        bookIds: [bookId],
      });

    expect(createResponse.status).toBe(201);
    const meetingId = createResponse.body.data.id;

    const rsvpResponse = await request(memberApp)
      .put(`/api/meetings/${meetingId}/rsvp`)
      .send({ status: 'yes' });
    expect(rsvpResponse.status).toBe(200);

    const detailResponse = await request(memberApp).get(
      `/api/meetings/${meetingId}`,
    );
    expect(detailResponse.body.data.rsvpCounts.yes).toBe(1);

    const patchResponse = await request(adminApp)
      .patch(`/api/meetings/${meetingId}`)
      .send({ recap: 'Great conversation', status: 'completed' });
    expect(patchResponse.body.data.recap).toBe('Great conversation');

    const listResponse = await request(memberApp).get('/api/meetings');
    expect(listResponse.body.data).toHaveLength(1);
  });

  it('prevents RSVP on cancelled meetings', async () => {
    const adminApp = createApp(adminUser);
    const memberApp = createApp(memberUser);

    const meeting = (
      await request(adminApp).post('/api/meetings').send({
        date: '2099-12-02',
        time: '20:00',
        location: 'Cafe',
      })
    ).body.data;
    await request(adminApp).delete(`/api/meetings/${meeting.id}`);

    const response = await request(memberApp)
      .put(`/api/meetings/${meeting.id}/rsvp`)
      .send({ status: 'maybe' });
    expect(response.status).toBe(422);
  });

  it('lets only an admin change or remove the answer of a member', async () => {
    const adminApp = createApp(adminUser);
    const memberApp = createApp(memberUser);
    const create = async (date: string) =>
      (
        await request(adminApp)
          .post('/api/meetings')
          .send({ date, time: '20:00', location: 'Cafe' })
      ).body.data.id;
    const meetingId = await create('2099-12-02');
    const answerFor = (
      app: express.Express,
      userId: number,
      status: unknown,
      id = meetingId,
    ) =>
      request(app).put(`/api/meetings/${id}/rsvps/${userId}`).send({ status });

    for (const app of [memberApp, createApp(memberTwo)]) {
      await request(app)
        .put(`/api/meetings/${meetingId}/rsvp`)
        .send({ status: 'yes' });
    }

    expect((await answerFor(memberApp, memberTwo.id, 'no')).status).toBe(403);

    const changed = await answerFor(adminApp, memberUser.id, 'no');
    expect(changed.status).toBe(200);
    expect(changed.body.data.rsvpCounts).toEqual({ yes: 1, no: 1, maybe: 0 });

    const removed = await answerFor(adminApp, memberUser.id, null);
    expect(removed.body.data.rsvps).toMatchObject([
      { userId: memberTwo.id, status: 'yes' },
    ]);

    // Also for a member who has not answered.
    const added = await answerFor(adminApp, memberUser.id, 'maybe');
    expect(added.body.data.rsvpCounts.maybe).toBe(1);

    expect((await answerFor(adminApp, 999_999, 'yes')).status).toBe(404);
    expect((await answerFor(adminApp, memberUser.id, 'late')).status).toBe(422);
    expect((await answerFor(adminApp, memberUser.id, undefined)).status).toBe(
      422,
    );
    const pastId = await create('2020-01-01');
    expect(
      (await answerFor(adminApp, memberUser.id, 'no', pastId)).body.error.code,
    ).toBe('RSVP_CLOSED');
    await request(adminApp).delete(`/api/meetings/${meetingId}`);
    expect(
      (await answerFor(adminApp, memberUser.id, 'no')).body.error.code,
    ).toBe('MEETING_CANCELLED');
  });

  it('supports date survey voting and meeting confirmation', async () => {
    const adminApp = createApp(adminUser);
    const memberApp = createApp(memberUser);
    const memberTwoApp = createApp(memberTwo);

    const survey = (
      await request(adminApp)
        .post('/api/date-surveys')
        .send({
          title: 'December meeting',
          closesAt: new Date(Date.now() + 3600_000).toISOString(),
          dates: ['2099-12-10', '2099-12-11'],
          time: '19:00',
          location: 'Online',
        })
    ).body.data;

    const firstOptionId = survey.options[0].id;
    const secondOptionId = survey.options[1].id;

    await request(memberApp)
      .post(`/api/date-surveys/${survey.id}/vote`)
      .send({ optionIds: [firstOptionId, secondOptionId] });
    await request(memberTwoApp)
      .post(`/api/date-surveys/${survey.id}/vote`)
      .send({ optionIds: [firstOptionId] });

    const closeResponse = await request(adminApp)
      .patch(`/api/date-surveys/${survey.id}/close`)
      .send({ optionId: firstOptionId, bookIds: [bookId] });
    expect(closeResponse.status).toBe(200);
    expect(closeResponse.body.data.status).toBe('closed');

    const meetings = await request(memberApp).get('/api/meetings');
    expect(meetings.body.data).toHaveLength(1);
    expect(meetings.body.data[0].date).toBe('2099-12-10');
    expect(meetings.body.data[0].books[0].title).toBe('Dune');
  });

  const getBooks = () =>
    db
      .select({ status: booksTable.status, dateRead: booksTable.dateRead })
      .from(booksTable)
      .orderBy(booksTable.id)
      .all();

  it('plans several books and marks them read when the meeting is done', async () => {
    const adminApp = createApp(adminUser);
    const second = await db
      .insert(booksTable)
      .values({ title: 'Emma', author: 'Jane Austen', status: 'pipeline' })
      .returning()
      .get();
    const details = { date: '2099-12-01', time: '19:30', location: 'Cafe' };

    const meeting = (
      await request(adminApp)
        .post('/api/meetings')
        .send({ ...details, bookIds: [bookId, second.id] })
    ).body.data;
    expect(meeting.books.map((book: { title: string }) => book.title)).toEqual([
      'Dune',
      'Emma',
    ]);
    expect((await getBooks()).map((book) => book.status)).toEqual([
      'reading',
      'reading',
    ]);

    const clash = await request(adminApp)
      .post('/api/meetings')
      .send({ ...details, bookIds: [second.id] });
    expect(clash.body.error.code).toBe('BOOK_ALREADY_SCHEDULED');

    await request(adminApp)
      .patch(`/api/meetings/${meeting.id}`)
      .send({ status: 'completed' });
    expect(await getBooks()).toEqual([
      { status: 'read', dateRead: '2099-12-01' },
      { status: 'read', dateRead: '2099-12-01' },
    ]);
    expect(
      (await request(adminApp).delete(`/api/meetings/${meeting.id}`)).status,
    ).toBe(422);
  });

  it('returns books to the reading list when removed or cancelled', async () => {
    const adminApp = createApp(adminUser);
    const details = { date: '2099-12-01', time: '19:30', location: 'Cafe' };
    const create = async () =>
      (
        await request(adminApp)
          .post('/api/meetings')
          .send({ ...details, bookIds: [bookId] })
      ).body.data;

    const first = await create();
    await request(adminApp)
      .patch(`/api/meetings/${first.id}`)
      .send({ bookIds: [] });
    expect((await getBooks())[0]!.status).toBe('pipeline');

    const second = await create();
    await request(adminApp).delete(`/api/meetings/${second.id}`);
    expect((await getBooks())[0]!.status).toBe('pipeline');
    expect((await create()).books).toHaveLength(1);
  });
});
