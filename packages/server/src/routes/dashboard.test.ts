import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '../db/client.js';
import { resetDatabase } from '../db/test-cleanup.js';
import {
  bookSurveysTable,
  booksTable,
  dateSurveyOptionsTable,
  dateSurveysTable,
  dateSurveyVotesTable,
  meetingBooksTable,
  meetingsTable,
  rsvpsTable,
  usersTable,
} from '../db/schema.js';
import { getLuxembourgDateString } from '../services/reminders.js';
import { dashboardRouter } from './dashboard.js';

const createApp = (user: Express.User) => {
  const app = express();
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
  app.use('/api/dashboard', dashboardRouter);
  return app;
};

describe('dashboardRouter', () => {
  beforeEach(() => resetDatabase());

  it('returns dashboard data for a member', async () => {
    const [admin, member] = await db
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
      ])
      .returning()
      .all();

    const book = await db
      .insert(booksTable)
      .values({ title: 'Dune', author: 'Frank Herbert', status: 'reading' })
      .returning()
      .get();
    const meeting = await db
      .insert(meetingsTable)
      .values({
        date: '2099-12-20',
        time: '19:00',
        location: 'Library',
        status: 'scheduled',
      })
      .returning()
      .get();
    await db
      .insert(meetingBooksTable)
      .values({ meetingId: meeting.id, bookId: book.id })
      .run();
    await db
      .insert(bookSurveysTable)
      .values({
        title: 'Vote',
        maxVotes: 1,
        closesAt: '2099-12-10T10:00:00.000Z',
        createdByUserId: admin!.id,
        status: 'open',
      })
      .run();
    await db
      .insert(rsvpsTable)
      .values({
        meetingId: meeting.id,
        userId: member!.id,
        status: 'yes',
        respondedAt: new Date().toISOString(),
      })
      .run();

    const response = await request(createApp({ ...member! })).get(
      '/api/dashboard',
    );

    expect(response.status).toBe(200);
    expect(response.body.data.nextMeeting.id).toBe(meeting.id);
    expect(response.body.data.nextMeeting.myRsvp).toBe('yes');
    expect(response.body.data.nextMeeting.books[0].title).toBe('Dune');
    expect(response.body.data.session).toMatchObject({
      title: 'Vote',
      voted: false,
    });
  });

  it('keeps showing a meeting on the day it happens', async () => {
    const user = await db
      .insert(usersTable)
      .values({ email: 'member@example.com', name: 'Member' })
      .returning()
      .get();
    const today = getLuxembourgDateString(new Date());
    await db
      .insert(meetingsTable)
      .values([
        { date: '2020-01-01', time: '19:00', location: 'Past' },
        { date: today, time: '00:00', location: 'Today' },
      ])
      .run();

    const response = await request(createApp(user)).get('/api/dashboard');
    expect(response.body.data.nextMeeting.location).toBe('Today');
    expect(response.body.data.nextMeeting.myRsvp).toBeNull();
  });

  it('lists open date polls and whether the member answered', async () => {
    const user = await db
      .insert(usersTable)
      .values({ email: 'member@example.com', name: 'Member' })
      .returning()
      .get();
    const poll = {
      createdByUserId: user.id,
      time: '19:00',
      location: 'Cafe',
      closesAt: '2099-01-01T10:00:00.000Z',
    };
    const polls = await db
      .insert(dateSurveysTable)
      .values([
        { ...poll, title: 'Answered' },
        { ...poll, title: 'Waiting' },
        { ...poll, title: 'Over', closesAt: '2020-01-01T10:00:00.000Z' },
      ])
      .returning()
      .all();
    const option = await db
      .insert(dateSurveyOptionsTable)
      .values({ dateSurveyId: polls[0]!.id, proposedDate: '2099-02-01' })
      .returning()
      .get();
    await db
      .insert(dateSurveyVotesTable)
      .values({
        dateSurveyId: polls[0]!.id,
        dateSurveyOptionId: option.id,
        userId: user.id,
      })
      .run();

    const response = await request(createApp(user)).get('/api/dashboard');
    expect(
      response.body.data.datePolls.map(
        (item: { title: string; answered: boolean }) => [
          item.title,
          item.answered,
        ],
      ),
    ).toEqual([
      ['Answered', true],
      ['Waiting', false],
    ]);
  });
});
