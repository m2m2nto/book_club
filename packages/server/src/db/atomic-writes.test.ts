import { eq, sql } from 'drizzle-orm';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createAuthToken } from '../auth/reset-tokens.js';
import { verifyPassword } from '../auth/password-auth.js';
import { createApp } from '../app.js';
import { bookSurveysRouter } from '../routes/book-surveys.js';
import { booksRouter } from '../routes/books.js';
import { dateSurveysRouter } from '../routes/date-surveys.js';
import { meetingsRouter } from '../routes/meetings.js';
import { db } from './client.js';
import {
  bookSurveyVotesTable,
  bookSurveysTable,
  booksTable,
  commentsTable,
  dateSurveyVotesTable,
  dateSurveysTable,
  meetingsTable,
  usersTable,
} from './schema.js';
import { resetDatabase } from './test-cleanup.js';

const createRouterApp = (user: Express.User) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { isAuthenticated: () => true, user });
    next();
  });
  app.use('/books', booksRouter);
  app.use('/meetings', meetingsRouter);
  app.use('/book-surveys', bookSurveysRouter);
  app.use('/date-surveys', dateSurveysRouter);
  return app;
};

// Makes one kind of write fail inside the database, wherever it comes from.
const failOn = (event: string, table: string) =>
  db.run(
    sql.raw(
      `create trigger test_failure before ${event} on ${table} begin select raise(abort, 'planned failure'); end`,
    ),
  );

describe('writes that must fully succeed or change nothing', () => {
  let admin: Express.User;
  let app: ReturnType<typeof createRouterApp>;
  let bookId: number;
  const closesAt = '2099-01-01T12:00:00.000Z';

  beforeEach(async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await resetDatabase();
    admin = await db
      .insert(usersTable)
      .values({ email: 'admin@example.com', name: 'Admin', role: 'admin' })
      .returning()
      .get();
    const book = await db
      .insert(booksTable)
      .values({ title: 'Dune', author: 'Frank Herbert', status: 'wishlist' })
      .returning()
      .get();
    bookId = book.id;
    app = createRouterApp(admin);
  });

  afterEach(async () => {
    await db.run(sql`drop trigger if exists test_failure`);
    vi.restoreAllMocks();
  });

  const getBook = () =>
    db.select().from(booksTable).where(eq(booksTable.id, bookId)).get();

  it('lets only one of two simultaneous uses of a link set the password', async () => {
    const { rawToken } = await createAuthToken({
      userId: admin.id,
      type: 'invite',
    });
    const passwords = ['FirstPass123!', 'SecondPass123!'];
    const server = createApp();

    const responses = await Promise.all(
      passwords.map(async (password) => {
        const agent = request.agent(server);
        const csrf = await agent.get('/auth/csrf');
        return agent
          .post('/auth/reset-password')
          .set('x-csrf-token', csrf.body.data.csrfToken)
          .send({ token: rawToken, password });
      }),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 400,
    ]);
    const winner = responses.findIndex((response) => response.status === 200);
    const user = await db.select().from(usersTable).get();
    expect(await verifyPassword(passwords[winner]!, user!.passwordHash!)).toBe(
      true,
    );
  });

  const openVoting = async () => {
    const session = (
      await request(app)
        .post('/book-surveys')
        .send({ title: 'Next', closesAt, bookIds: [bookId] })
    ).body.data;
    await request(app)
      .patch(`/book-surveys/${session.id}/open-voting`)
      .send({ closesAt });
    return session;
  };

  it('keeps one set of picks after two simultaneous votes', async () => {
    const session = await openVoting();
    const vote = () =>
      request(app)
        .post(`/book-surveys/${session.id}/vote`)
        .send({ votes: [{ optionId: session.options[0].id, points: 5 }] });

    const responses = await Promise.all([vote(), vote()]);

    expect(responses.map((response) => response.status)).toEqual([201, 201]);
    expect(await db.$count(bookSurveyVotesTable)).toBe(1);
  });

  it('keeps the earlier picks when saving new ones fails', async () => {
    const session = await openVoting();
    const vote = () =>
      request(app)
        .post(`/book-surveys/${session.id}/vote`)
        .send({ votes: [{ optionId: session.options[0].id, points: 5 }] });
    expect((await vote()).status).toBe(201);

    await failOn('insert', 'book_survey_votes');

    expect((await vote()).status).toBe(500);
    expect(await db.$count(bookSurveyVotesTable)).toBe(1);
  });

  it('keeps the earlier date vote when saving a new one fails', async () => {
    const survey = (
      await request(app)
        .post('/date-surveys')
        .send({
          title: 'When',
          closesAt,
          dates: ['2099-02-01', '2099-02-02'],
          time: '19:00',
          location: 'Cafe',
        })
    ).body.data;
    const vote = (index: number) =>
      request(app)
        .post(`/date-surveys/${survey.id}/vote`)
        .send({ optionIds: [survey.options[index].id] });
    expect((await vote(0)).status).toBe(201);

    await failOn('insert', 'date_survey_votes');

    expect((await vote(1)).status).toBe(500);
    const votes = await db.select().from(dateSurveyVotesTable).all();
    expect(votes.map((row) => row.dateSurveyOptionId)).toEqual([
      survey.options[0].id,
    ]);
  });

  it('creates no meeting when closing a date survey fails, and only one when it is closed twice', async () => {
    const survey = (
      await request(app)
        .post('/date-surveys')
        .send({
          title: 'When',
          closesAt,
          dates: ['2099-02-01', '2099-02-02'],
          time: '19:00',
          location: 'Cafe',
        })
    ).body.data;
    const close = () =>
      request(app)
        .patch(`/date-surveys/${survey.id}/close`)
        .send({ optionId: survey.options[0].id });

    await failOn('update', 'date_surveys');
    expect((await close()).status).toBe(500);
    expect(await db.$count(meetingsTable)).toBe(0);
    await db.run(sql`drop trigger test_failure`);

    const closed = await close();
    expect(closed.status).toBe(200);
    const meeting = await db.select().from(meetingsTable).get();
    expect(closed.body.data.meetingId).toBe(meeting!.id);
    expect((await close()).status).toBe(422);
    expect(await db.$count(meetingsTable)).toBe(1);
  });

  it('leaves a book survey open when moving the winner fails', async () => {
    const survey = await openVoting();

    await failOn('update', 'books');
    const response = await request(app).patch(
      `/book-surveys/${survey.id}/close`,
    );

    expect(response.status).toBe(500);
    expect((await db.select().from(bookSurveysTable).get())!.status).toBe(
      'open',
    );
  });

  it('creates no survey when saving its options fails', async () => {
    await failOn('insert', 'date_survey_options');
    const response = await request(app)
      .post('/date-surveys')
      .send({
        title: 'When',
        closesAt,
        dates: ['2099-02-01', '2099-02-02'],
        time: '19:00',
        location: 'Cafe',
      });

    expect(response.status).toBe(500);
    expect(await db.$count(dateSurveysTable)).toBe(0);
  });

  it('changes neither the meeting nor the book when one of them fails', async () => {
    const details = { date: '2099-02-01', time: '19:00', location: 'Cafe' };
    await failOn('update', 'books');
    const created = await request(app)
      .post('/meetings')
      .send({ ...details, bookIds: [bookId] });
    expect(created.status).toBe(500);
    expect(await db.$count(meetingsTable)).toBe(0);
    await db.run(sql`drop trigger test_failure`);

    const meeting = (await request(app).post('/meetings').send(details)).body
      .data;
    await failOn('update', 'meetings');
    const patched = await request(app)
      .patch(`/meetings/${meeting.id}`)
      .send({ bookIds: [bookId] });
    expect(patched.status).toBe(500);
    expect((await getBook())!.status).toBe('wishlist');
  });

  it('keeps comments when deleting a book fails, and refuses books in use', async () => {
    await db
      .insert(commentsTable)
      .values({ bookId, userId: admin.id, text: 'Keep me' })
      .run();
    await failOn('delete', 'books');
    expect((await request(app).delete(`/books/${bookId}`)).status).toBe(500);
    expect(await db.$count(commentsTable)).toBe(1);
    await db.run(sql`drop trigger test_failure`);

    await db
      .insert(meetingsTable)
      .values({ date: '2099-02-01', time: '19:00', location: 'Cafe', bookId })
      .run();
    const inUse = await request(app).delete(`/books/${bookId}`);
    expect(inUse.status).toBe(422);
    expect(inUse.body.error.code).toBe('BOOK_IN_USE');
  });
});
