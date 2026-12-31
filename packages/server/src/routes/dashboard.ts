import { and, asc, desc, eq, gte, ne, sql } from 'drizzle-orm';
import { Router } from 'express';

import { db } from '../db/client.js';
import {
  bookSurveysTable,
  bookSurveyVotesTable,
  booksTable,
  dateSurveysTable,
  dateSurveyVotesTable,
  meetingsTable,
  orderAnswersTable,
  ordersTable,
  rsvpsTable,
  suggestionsTable,
} from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';
import { getMeetingBooks } from '../services/meeting-books.js';
import { getLuxembourgDateString } from '../services/reminders.js';
import { areSuggestionsOn } from '../services/suggestion-assistant.js';
import { openingOf } from './suggestions.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  const userId = req.user!.id;
  const today = getLuxembourgDateString(new Date());

  const upcoming = await db
    .select({
      id: meetingsTable.id,
      date: meetingsTable.date,
      time: meetingsTable.time,
      location: meetingsTable.location,
    })
    .from(meetingsTable)
    .where(
      and(
        eq(meetingsTable.status, 'scheduled'),
        gte(meetingsTable.date, today),
      ),
    )
    .orderBy(asc(meetingsTable.date), asc(meetingsTable.time))
    .all();
  const books = await getMeetingBooks(upcoming.map((meeting) => meeting.id));
  const myRsvps = await db
    .select({ meetingId: rsvpsTable.meetingId, status: rsvpsTable.status })
    .from(rsvpsTable)
    .where(eq(rsvpsTable.userId, userId))
    .all();
  const meetings = upcoming.map((meeting) => ({
    ...meeting,
    books: books.get(meeting.id) ?? [],
    myRsvp:
      myRsvps.find((rsvp) => rsvp.meetingId === meeting.id)?.status ?? null,
  }));

  const openPolls = await db
    .select({
      id: dateSurveysTable.id,
      title: dateSurveysTable.title,
      closesAt: dateSurveysTable.closesAt,
    })
    .from(dateSurveysTable)
    .where(eq(dateSurveysTable.status, 'open'))
    .orderBy(asc(dateSurveysTable.closesAt))
    .all();
  const answeredPolls = await db
    .selectDistinct({ id: dateSurveyVotesTable.dateSurveyId })
    .from(dateSurveyVotesTable)
    .where(eq(dateSurveyVotesTable.userId, userId))
    .all();

  const orders = await db
    .select({
      id: ordersTable.id,
      title: ordersTable.title,
      closesAt: ordersTable.closesAt,
      answer: orderAnswersTable.id,
    })
    .from(ordersTable)
    .leftJoin(
      orderAnswersTable,
      and(
        eq(orderAnswersTable.orderId, ordersTable.id),
        eq(orderAnswersTable.userId, userId),
      ),
    )
    .orderBy(asc(ordersTable.closesAt))
    .all();

  const session = await db
    .select({
      id: bookSurveysTable.id,
      title: bookSurveysTable.title,
      status: bookSurveysTable.status,
      closesAt: bookSurveysTable.closesAt,
    })
    .from(bookSurveysTable)
    .where(ne(bookSurveysTable.status, 'closed'))
    .orderBy(desc(bookSurveysTable.id))
    .get();
  const voted = session
    ? await db.$count(
        bookSurveyVotesTable,
        and(
          eq(bookSurveyVotesTable.surveyId, session.id),
          eq(bookSurveyVotesTable.userId, userId),
        ),
      )
    : 0;

  // Chosen for the year, but not planned for a meeting yet.
  const laterBooks = await db
    .select({
      id: booksTable.id,
      title: booksTable.title,
      author: booksTable.author,
      coverUrl: booksTable.coverUrl,
      plannedMonth: booksTable.plannedMonth,
    })
    .from(booksTable)
    .where(eq(booksTable.status, 'pipeline'))
    .orderBy(
      sql`${booksTable.plannedMonth} is null`,
      asc(booksTable.plannedMonth),
      asc(booksTable.title),
    )
    .all();

  // This member's suggestions for the app that an organizer asked about.
  const questions = areSuggestionsOn()
    ? await db
        .select({
          id: suggestionsTable.id,
          brief: suggestionsTable.brief,
          opening: openingOf,
        })
        .from(suggestionsTable)
        .where(
          and(
            eq(suggestionsTable.userId, userId),
            eq(suggestionsTable.status, 'question'),
          ),
        )
        .orderBy(asc(suggestionsTable.id))
        .all()
    : [];

  res.json({
    data: {
      suggestionQuestions: questions.map(({ id, brief, opening }) => ({
        id,
        title: brief?.title ?? null,
        opening,
      })),
      nextMeeting: meetings[0] ?? null,
      laterMeetings: meetings.slice(1),
      datePolls: openPolls
        .filter((poll) => new Date(poll.closesAt).getTime() > Date.now())
        .map((poll) => ({
          ...poll,
          answered: answeredPolls.some((answer) => answer.id === poll.id),
        })),
      orders: orders
        .filter((order) => new Date(order.closesAt).getTime() > Date.now())
        .map(({ answer, ...order }) => ({
          ...order,
          answered: answer !== null,
        })),
      session: session ? { ...session, voted: voted > 0 } : null,
      laterBooks,
    },
    error: null,
  });
});

export const dashboardRouter = router;
