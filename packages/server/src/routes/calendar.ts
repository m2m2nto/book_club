import crypto from 'node:crypto';

import { and, asc, eq, ne } from 'drizzle-orm';
import { Router } from 'express';

import { db } from '../db/client.js';
import { meetingsTable, usersTable } from '../db/schema.js';
import { calendarToken, renderCalendarFeed } from '../services/calendar.js';
import { getMeetingBooks } from '../services/meeting-books.js';

const router = Router();

// Every meeting, for the calendar app of one member. Cancelled ones are left
// out, so they disappear from the calendar.
router.get('/:userId/:token.ics', async (req, res) => {
  const userId = Number(req.params.userId);
  const expected = Buffer.from(calendarToken(userId));
  const actual = Buffer.from(req.params.token);
  const member =
    actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected)
      ? await db
          .select({ language: usersTable.language })
          .from(usersTable)
          .where(and(eq(usersTable.id, userId), eq(usersTable.active, true)))
          .get()
      : undefined;
  if (!member) {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'Calendar not found.' },
    });
    return;
  }

  const meetings = await db
    .select()
    .from(meetingsTable)
    .where(ne(meetingsTable.status, 'cancelled'))
    .orderBy(asc(meetingsTable.date))
    .all();
  const books = await getMeetingBooks(meetings.map((meeting) => meeting.id));
  res.type('text/calendar').send(
    renderCalendarFeed(
      meetings.map((meeting) => ({
        ...meeting,
        books: books.get(meeting.id) ?? [],
      })),
      member.language ?? 'en',
    ),
  );
});

export const calendarRouter = router;
