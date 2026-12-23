import { and, asc, count, desc, eq, gt, notInArray } from 'drizzle-orm';
import { Router } from 'express';

import { db } from '../db/client.js';
import {
  bookSurveysTable,
  meetingsTable,
  rsvpsTable,
  usersTable,
} from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  const today = new Date().toISOString().slice(0, 10);

  const currentBook = await db
    .select({
      id: meetingsTable.id,
      date: meetingsTable.date,
      time: meetingsTable.time,
      location: meetingsTable.location,
      bookId: meetingsTable.bookId,
    })
    .from(meetingsTable)
    .where(
      and(eq(meetingsTable.status, 'scheduled'), gt(meetingsTable.date, today)),
    )
    .orderBy(asc(meetingsTable.date), asc(meetingsTable.time))
    .get();

  const nextMeeting = await db
    .select()
    .from(meetingsTable)
    .where(
      and(eq(meetingsTable.status, 'scheduled'), gt(meetingsTable.date, today)),
    )
    .orderBy(asc(meetingsTable.date), asc(meetingsTable.time))
    .get();

  const myRsvp = nextMeeting
    ? await db
        .select()
        .from(rsvpsTable)
        .where(
          and(
            eq(rsvpsTable.meetingId, nextMeeting.id),
            eq(rsvpsTable.userId, req.user!.id),
          ),
        )
        .get()
    : null;

  const openSurveys = await db
    .select()
    .from(bookSurveysTable)
    .where(eq(bookSurveysTable.status, 'open'))
    .orderBy(desc(bookSurveysTable.createdAt))
    .all();

  const answeredMeetingIds = (
    await db
      .select({ meetingId: rsvpsTable.meetingId })
      .from(rsvpsTable)
      .where(eq(rsvpsTable.userId, req.user!.id))
      .all()
  ).map((row) => row.meetingId);

  const pendingRsvps = await db
    .select({
      id: meetingsTable.id,
      date: meetingsTable.date,
      time: meetingsTable.time,
      location: meetingsTable.location,
      bookId: meetingsTable.bookId,
      status: meetingsTable.status,
      recap: meetingsTable.recap,
      createdAt: meetingsTable.createdAt,
      updatedAt: meetingsTable.updatedAt,
    })
    .from(meetingsTable)
    .where(
      and(
        eq(meetingsTable.status, 'scheduled'),
        gt(meetingsTable.date, today),
        notInArray(meetingsTable.id, answeredMeetingIds),
      ),
    )
    .orderBy(asc(meetingsTable.date))
    .all();

  const adminSummary =
    req.user!.role === 'admin'
      ? {
          users:
            (
              await db
                .select({ value: count(usersTable.id) })
                .from(usersTable)
                .get()
            )?.value ?? 0,
          meetings:
            (
              await db
                .select({ value: count(meetingsTable.id) })
                .from(meetingsTable)
                .get()
            )?.value ?? 0,
          openSurveys: openSurveys.length,
        }
      : null;

  res.json({
    data: {
      currentBook,
      nextMeeting,
      myRsvp,
      openSurveys,
      pendingRsvps,
      adminSummary,
    },
    error: null,
  });
});

export const dashboardRouter = router;
