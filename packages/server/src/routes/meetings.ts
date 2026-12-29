import { and, asc, count, eq, inArray } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import {
  meetingCancelled,
  meetingChanged,
  meetingPlanned,
} from '../../../shared/src/messages.js';
import { db } from '../db/client.js';
import {
  booksTable,
  meetingBooksTable,
  meetingsTable,
  reminderDeliveriesTable,
  rsvpsTable,
  usersTable,
} from '../db/schema.js';
import { env } from '../env.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { renderCalendar } from '../services/calendar.js';
import {
  findBookProblem,
  getMeetingBooks,
  linkBooksToNewMeeting,
} from '../services/meeting-books.js';
import { notifyMembers } from '../services/notifications.js';
import { getLuxembourgDateString } from '../services/reminders.js';

const router = Router();

const meetingIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
const bookIdsSchema = z
  .array(z.coerce.number().int().positive())
  .transform((ids) => [...new Set(ids)]);
const createMeetingSchema = z.object({
  date: z.string().trim().min(1).max(50),
  time: z.string().trim().min(1).max(50),
  location: z.string().trim().min(1).max(500),
  bookIds: bookIdsSchema.optional().default([]),
  notify: z.boolean().optional().default(false),
});
const rsvpBodySchema = z.object({
  status: z.enum(['yes', 'no', 'maybe']),
});
const memberRsvpParamsSchema = meetingIdParamsSchema.extend({
  userId: z.coerce.number().int().positive(),
});
const memberRsvpBodySchema = z.object({
  status: rsvpBodySchema.shape.status.nullable(),
});

// Books no longer planned for a meeting go back to the reading list.
const releaseBooks = (bookIds: number[]) => [
  db
    .delete(meetingBooksTable)
    .where(inArray(meetingBooksTable.bookId, bookIds)),
  db
    .update(booksTable)
    .set({ status: 'pipeline', dateRead: null })
    .where(inArray(booksTable.id, bookIds)),
];

const mapMeeting = async (meetingId: number) => {
  const meeting = await db
    .select({
      id: meetingsTable.id,
      date: meetingsTable.date,
      time: meetingsTable.time,
      location: meetingsTable.location,
      status: meetingsTable.status,
      recap: meetingsTable.recap,
      createdAt: meetingsTable.createdAt,
      updatedAt: meetingsTable.updatedAt,
    })
    .from(meetingsTable)
    .where(eq(meetingsTable.id, meetingId))
    .get();

  if (!meeting) return null;

  const rsvps = await db
    .select({
      id: rsvpsTable.id,
      meetingId: rsvpsTable.meetingId,
      userId: rsvpsTable.userId,
      status: rsvpsTable.status,
      respondedAt: rsvpsTable.respondedAt,
      updatedAt: rsvpsTable.updatedAt,
      userName: usersTable.name,
    })
    .from(rsvpsTable)
    .innerJoin(usersTable, eq(usersTable.id, rsvpsTable.userId))
    .where(eq(rsvpsTable.meetingId, meetingId))
    .orderBy(asc(usersTable.name))
    .all();

  return {
    ...meeting,
    books: (await getMeetingBooks([meetingId])).get(meetingId) ?? [],
    rsvps,
    rsvpCounts: {
      yes: rsvps.filter((row) => row.status === 'yes').length,
      no: rsvps.filter((row) => row.status === 'no').length,
      maybe: rsvps.filter((row) => row.status === 'maybe').length,
    },
  };
};

const findRsvpProblem = async (meetingId: number) => {
  const meeting = await db
    .select()
    .from(meetingsTable)
    .where(eq(meetingsTable.id, meetingId))
    .get();
  if (!meeting) {
    return { status: 404, code: 'NOT_FOUND', message: 'Meeting not found.' };
  }
  if (meeting.status === 'cancelled') {
    return {
      status: 422,
      code: 'MEETING_CANCELLED',
      message: 'Cannot RSVP to a cancelled meeting.',
    };
  }
  if (
    new Date(meeting.date).getTime() <
    new Date(new Date().toISOString().slice(0, 10)).getTime()
  ) {
    return {
      status: 422,
      code: 'RSVP_CLOSED',
      message: 'RSVPs are closed for this meeting.',
    };
  }
  return null;
};

const saveRsvp = (
  meetingId: number,
  userId: number,
  status: z.infer<typeof rsvpBodySchema>['status'],
) => {
  const now = new Date().toISOString();
  return db
    .insert(rsvpsTable)
    .values({ meetingId, userId, status, respondedAt: now })
    .onConflictDoUpdate({
      target: [rsvpsTable.meetingId, rsvpsTable.userId],
      set: { status, respondedAt: now, updatedAt: now },
    })
    .returning()
    .get();
};

router.get('/', requireAuth, async (_req, res) => {
  const meetings = await db
    .select({
      id: meetingsTable.id,
      date: meetingsTable.date,
      time: meetingsTable.time,
      location: meetingsTable.location,
      status: meetingsTable.status,
      recap: meetingsTable.recap,
      createdAt: meetingsTable.createdAt,
      updatedAt: meetingsTable.updatedAt,
      rsvpCount: count(rsvpsTable.id),
    })
    .from(meetingsTable)
    .leftJoin(rsvpsTable, eq(rsvpsTable.meetingId, meetingsTable.id))
    .groupBy(meetingsTable.id)
    .orderBy(asc(meetingsTable.date), asc(meetingsTable.time))
    .all();

  const books = await getMeetingBooks(meetings.map((meeting) => meeting.id));

  res.json({
    data: meetings.map((meeting) => ({
      ...meeting,
      books: books.get(meeting.id) ?? [],
    })),
    error: null,
  });
});

router.get('/:id', requireAuth, async (req, res) => {
  const parsedParams = meetingIdParamsSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(422).json({
      data: null,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid meeting id.' },
    });
    return;
  }

  const meeting = await mapMeeting(parsedParams.data.id);
  if (!meeting) {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'Meeting not found.' },
    });
    return;
  }

  res.json({ data: meeting, error: null });
});

router.get('/:id/calendar.ics', requireAuth, async (req, res) => {
  const parsedParams = meetingIdParamsSchema.safeParse(req.params);
  const meeting = parsedParams.success
    ? await mapMeeting(parsedParams.data.id)
    : null;
  if (!meeting || meeting.status === 'cancelled') {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'Meeting not found.' },
    });
    return;
  }

  res
    .type('text/calendar')
    // Inline lets iPhones offer to add the event instead of saving a file.
    .set('Content-Disposition', 'inline; filename="meeting.ics"')
    .send(renderCalendar(meeting, req.user!.language ?? 'en'));
});

router.post('/', requireAdmin, async (req, res) => {
  const parsedBody = createMeetingSchema.safeParse(req.body);

  if (!parsedBody.success) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Date, time, and location are required.',
      },
    });
    return;
  }

  const { date, time, location, bookIds, notify } = parsedBody.data;

  const problem = await findBookProblem(bookIds, null);
  if (problem) {
    res.status(problem.status).json({
      data: null,
      error: { code: problem.code, message: problem.message },
    });
    return;
  }

  const [[created]] = await db.batch([
    db
      .insert(meetingsTable)
      .values({ date, time, location, status: 'scheduled' })
      .returning({ id: meetingsTable.id }),
    ...linkBooksToNewMeeting(bookIds),
  ]);

  const meeting = (await mapMeeting(created!.id))!;
  const emailed = notify
    ? await notifyMembers(
        (language) => meetingPlanned(meeting, env.clientUrl, language),
        { calendar: (language) => renderCalendar(meeting, language) },
      )
    : undefined;
  res.status(201).json({ data: { ...meeting, emailed }, error: null });
});

router.patch('/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(422).json({
      data: null,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid meeting id.' },
    });
    return;
  }

  const existing = await db
    .select()
    .from(meetingsTable)
    .where(eq(meetingsTable.id, id))
    .get();
  if (!existing) {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'Meeting not found.' },
    });
    return;
  }

  const updates: Partial<typeof existing> = {};
  if (typeof req.body.date === 'string') updates.date = req.body.date;
  if (typeof req.body.time === 'string') updates.time = req.body.time;
  if (typeof req.body.location === 'string' && req.body.location.trim())
    updates.location = req.body.location.trim();
  if (typeof req.body.recap === 'string')
    updates.recap = req.body.recap.trim() || null;
  if (
    typeof req.body.status === 'string' &&
    ['scheduled', 'completed'].includes(req.body.status)
  )
    updates.status = req.body.status;

  const currentBookIds = ((await getMeetingBooks([id])).get(id) ?? []).map(
    (book) => book.id,
  );
  let bookIds = currentBookIds;
  if (req.body.bookIds !== undefined) {
    const parsedBookIds = bookIdsSchema.safeParse(req.body.bookIds);
    if (!parsedBookIds.success) {
      res.status(422).json({
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Invalid books.' },
      });
      return;
    }
    bookIds = parsedBookIds.data;
    const problem = await findBookProblem(bookIds, id);
    if (problem) {
      res.status(problem.status).json({
        data: null,
        error: { code: problem.code, message: problem.message },
      });
      return;
    }
  }

  if (!Object.keys(updates).length && req.body.bookIds === undefined) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'No valid fields to update.',
      },
    });
    return;
  }

  const meeting = { ...existing, ...updates };
  const added = bookIds.filter((bookId) => !currentBookIds.includes(bookId));
  const removed = currentBookIds.filter((bookId) => !bookIds.includes(bookId));

  // Answers and reminders were for the old day. Correcting the date of a past
  // meeting keeps them.
  const isMoved =
    meeting.status === 'scheduled' &&
    meeting.date !== existing.date &&
    meeting.date >= getLuxembourgDateString(new Date());

  await db.batch([
    db
      .update(meetingsTable)
      .set({ ...updates, updatedAt: new Date().toISOString() })
      .where(eq(meetingsTable.id, id)),
    ...(isMoved
      ? [
          db.delete(rsvpsTable).where(eq(rsvpsTable.meetingId, id)),
          db
            .delete(reminderDeliveriesTable)
            .where(eq(reminderDeliveriesTable.meetingId, id)),
        ]
      : []),
    ...(removed.length ? releaseBooks(removed) : []),
    ...(added.length
      ? [
          db
            .insert(meetingBooksTable)
            .values(added.map((bookId) => ({ meetingId: id, bookId }))),
          db
            .update(booksTable)
            .set({ status: 'reading' })
            .where(inArray(booksTable.id, added)),
        ]
      : []),
    // Finishing a meeting moves its books to the club's history.
    ...(meeting.status === 'completed' && bookIds.length
      ? [
          db
            .update(booksTable)
            .set({ status: 'read', dateRead: meeting.date })
            .where(inArray(booksTable.id, bookIds)),
        ]
      : []),
  ]);

  const hasNews =
    added.length > 0 ||
    removed.length > 0 ||
    (['date', 'time', 'location'] as const).some(
      (field) => meeting[field] !== existing[field],
    );
  const saved = (await mapMeeting(id))!;
  const emailed =
    req.body.notify === true && hasNews
      ? await notifyMembers(
          (language) =>
            meetingChanged(saved, existing.date, env.clientUrl, language),
          { calendar: (language) => renderCalendar(saved, language) },
        )
      : undefined;
  res.json({ data: { ...saved, emailed }, error: null });
});

router.delete('/:id', requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(422).json({
      data: null,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid meeting id.' },
    });
    return;
  }

  const existing = await db
    .select()
    .from(meetingsTable)
    .where(eq(meetingsTable.id, id))
    .get();
  if (!existing) {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'Meeting not found.' },
    });
    return;
  }

  if (existing.status === 'completed') {
    res.status(422).json({
      data: null,
      error: {
        code: 'MEETING_COMPLETED',
        message: 'A finished meeting cannot be cancelled.',
      },
    });
    return;
  }

  const bookIds = ((await getMeetingBooks([id])).get(id) ?? []).map(
    (book) => book.id,
  );
  await db.batch([
    db
      .update(meetingsTable)
      .set({ status: 'cancelled' })
      .where(eq(meetingsTable.id, id)),
    ...(bookIds.length ? releaseBooks(bookIds) : []),
  ]);

  const cancelled = (await mapMeeting(id))!;
  const emailed =
    req.query.notify === 'true' && existing.status === 'scheduled'
      ? await notifyMembers((language) => meetingCancelled(cancelled, language))
      : undefined;
  res.json({ data: { ...cancelled, emailed }, error: null });
});

router.put('/:id/rsvp', requireAuth, async (req, res) => {
  const parsedParams = meetingIdParamsSchema.safeParse(req.params);
  const parsedBody = rsvpBodySchema.safeParse(req.body);

  if (!parsedParams.success || !parsedBody.success) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Meeting id and valid RSVP status are required.',
      },
    });
    return;
  }

  const id = parsedParams.data.id;
  const { status } = parsedBody.data;

  const problem = await findRsvpProblem(id);
  if (problem) {
    res.status(problem.status).json({
      data: null,
      error: { code: problem.code, message: problem.message },
    });
    return;
  }

  const rsvp = await saveRsvp(id, req.user!.id, status);
  res.json({ data: rsvp, error: null });
});

// An organizer answers for a member, or removes their answer with null.
router.put('/:id/rsvps/:userId', requireAdmin, async (req, res) => {
  const parsedParams = memberRsvpParamsSchema.safeParse(req.params);
  const parsedBody = memberRsvpBodySchema.safeParse(req.body);

  if (!parsedParams.success || !parsedBody.success) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Meeting id and valid RSVP status are required.',
      },
    });
    return;
  }

  const { id, userId } = parsedParams.data;
  const { status } = parsedBody.data;

  const problem = await findRsvpProblem(id);
  if (problem) {
    res.status(problem.status).json({
      data: null,
      error: { code: problem.code, message: problem.message },
    });
    return;
  }

  const member = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .get();
  if (!member) {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'User not found.' },
    });
    return;
  }

  if (status) {
    await saveRsvp(id, userId, status);
  } else {
    await db
      .delete(rsvpsTable)
      .where(and(eq(rsvpsTable.meetingId, id), eq(rsvpsTable.userId, userId)))
      .run();
  }

  res.json({ data: await mapMeeting(id), error: null });
});

router.get('/:id/rsvps', requireAuth, async (req, res) => {
  const parsedParams = meetingIdParamsSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(422).json({
      data: null,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid meeting id.' },
    });
    return;
  }

  const id = parsedParams.data.id;

  const rows = await db
    .select({
      id: rsvpsTable.id,
      meetingId: rsvpsTable.meetingId,
      userId: rsvpsTable.userId,
      status: rsvpsTable.status,
      respondedAt: rsvpsTable.respondedAt,
      updatedAt: rsvpsTable.updatedAt,
      userName: usersTable.name,
    })
    .from(rsvpsTable)
    .innerJoin(usersTable, eq(usersTable.id, rsvpsTable.userId))
    .where(eq(rsvpsTable.meetingId, id))
    .orderBy(asc(usersTable.name))
    .all();

  res.json({ data: rows, error: null });
});

export const meetingsRouter = router;
