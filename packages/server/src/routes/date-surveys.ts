import { and, asc, count, desc, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { datesAsked, meetingPlanned } from '../../../shared/src/messages.js';
import { db } from '../db/client.js';
import {
  dateSurveyOptionsTable,
  dateSurveyVotesTable,
  dateSurveysTable,
  meetingsTable,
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

const router = Router();

const surveyIdParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});
const createDateSurveySchema = z.object({
  title: z.string().trim().min(1).max(200),
  closesAt: z.string().datetime({ offset: true }),
  dates: z.array(z.string().trim().min(1).max(50)).min(2),
  time: z.string().trim().min(1).max(50),
  location: z.string().trim().min(1).max(500),
  notify: z.boolean().optional().default(false),
});
const voteDateSurveySchema = z.object({
  optionIds: z.array(z.coerce.number().int().positive()).min(1),
});
const closeDateSurveySchema = z.object({
  optionId: z.coerce.number().int().positive(),
  bookIds: z
    .array(z.coerce.number().int().positive())
    .transform((ids) => [...new Set(ids)])
    .optional(),
  notify: z.boolean().optional().default(false),
});

const mapDateSurvey = async (surveyId: number) => {
  const survey = await db
    .select()
    .from(dateSurveysTable)
    .where(eq(dateSurveysTable.id, surveyId))
    .get();
  if (!survey) return null;

  const options = await db
    .select({
      id: dateSurveyOptionsTable.id,
      dateSurveyId: dateSurveyOptionsTable.dateSurveyId,
      proposedDate: dateSurveyOptionsTable.proposedDate,
      votes: count(dateSurveyVotesTable.id),
    })
    .from(dateSurveyOptionsTable)
    .leftJoin(
      dateSurveyVotesTable,
      eq(dateSurveyVotesTable.dateSurveyOptionId, dateSurveyOptionsTable.id),
    )
    .where(eq(dateSurveyOptionsTable.dateSurveyId, surveyId))
    .groupBy(dateSurveyOptionsTable.id)
    .orderBy(asc(dateSurveyOptionsTable.proposedDate))
    .all();

  const votes = await db
    .select()
    .from(dateSurveyVotesTable)
    .where(eq(dateSurveyVotesTable.dateSurveyId, surveyId))
    .all();

  return { ...survey, options, votes };
};

router.get('/', requireAuth, async (_req, res) => {
  const rows = await db
    .select()
    .from(dateSurveysTable)
    .orderBy(desc(dateSurveysTable.createdAt))
    .all();
  const surveys = await Promise.all(
    rows.map((survey) => mapDateSurvey(survey.id)),
  );
  res.json({ data: surveys.filter(Boolean), error: null });
});

router.get('/:id', requireAuth, async (req, res) => {
  const parsedParams = surveyIdParamsSchema.safeParse(req.params);
  if (!parsedParams.success) {
    res.status(422).json({
      data: null,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid date survey id.' },
    });
    return;
  }

  const survey = await mapDateSurvey(parsedParams.data.id);
  if (!survey) {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'Date survey not found.' },
    });
    return;
  }
  res.json({ data: survey, error: null });
});

router.post('/', requireAdmin, async (req, res) => {
  const parsedBody = createDateSurveySchema.safeParse(req.body);

  if (!parsedBody.success) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message:
          'Title, closesAt, time, location, and at least two dates are required.',
      },
    });
    return;
  }

  const { title, closesAt, time, location } = parsedBody.data;
  const dates = parsedBody.data.dates.map((date) => date.trim());

  if (new Set(dates).size !== dates.length) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Date survey options must be unique.',
      },
    });
    return;
  }

  const [[survey]] = await db.batch([
    db
      .insert(dateSurveysTable)
      .values({
        title,
        closesAt,
        createdByUserId: req.user!.id,
        status: 'open',
        time,
        location,
      })
      .returning({ id: dateSurveysTable.id }),
    db.insert(dateSurveyOptionsTable).values(
      dates.map((proposedDate) => ({
        dateSurveyId: sql`(select max(id) from ${dateSurveysTable})`,
        proposedDate,
      })),
    ),
  ]);

  const created = (await mapDateSurvey(survey!.id))!;
  const emailed = parsedBody.data.notify
    ? await notifyMembers((language) =>
        datesAsked(created, env.clientUrl, language),
      )
    : undefined;
  res.status(201).json({ data: { ...created, emailed }, error: null });
});

router.post('/:id/vote', requireAuth, async (req, res) => {
  const parsedParams = surveyIdParamsSchema.safeParse(req.params);
  const parsedBody = voteDateSurveySchema.safeParse(req.body);

  if (!parsedParams.success || !parsedBody.success) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Date survey id and selected options are required.',
      },
    });
    return;
  }

  const id = parsedParams.data.id;
  const optionIds = parsedBody.data.optionIds;

  if (new Set(optionIds).size !== optionIds.length) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Selected options must be unique.',
      },
    });
    return;
  }

  const survey = await db
    .select()
    .from(dateSurveysTable)
    .where(eq(dateSurveysTable.id, id))
    .get();
  if (!survey) {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'Date survey not found.' },
    });
    return;
  }

  if (
    survey.status !== 'open' ||
    new Date(survey.closesAt).getTime() < Date.now()
  ) {
    res.status(422).json({
      data: null,
      error: {
        code: 'SURVEY_CLOSED',
        message: 'Voting is closed for this date survey.',
      },
    });
    return;
  }

  const validOptionIds = (
    await db
      .select({ id: dateSurveyOptionsTable.id })
      .from(dateSurveyOptionsTable)
      .where(eq(dateSurveyOptionsTable.dateSurveyId, id))
      .all()
  ).map((row) => row.id);

  if (optionIds.some((optionId) => !validOptionIds.includes(optionId))) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Votes must reference valid date options.',
      },
    });
    return;
  }

  await db.batch([
    db
      .delete(dateSurveyVotesTable)
      .where(
        and(
          eq(dateSurveyVotesTable.dateSurveyId, id),
          eq(dateSurveyVotesTable.userId, req.user!.id),
        ),
      ),
    db.insert(dateSurveyVotesTable).values(
      optionIds.map((optionId) => ({
        dateSurveyId: id,
        dateSurveyOptionId: optionId,
        userId: req.user!.id,
      })),
    ),
  ]);

  res.status(201).json({ data: await mapDateSurvey(id), error: null });
});

router.patch('/:id/close', requireAdmin, async (req, res) => {
  const parsedParams = surveyIdParamsSchema.safeParse(req.params);
  const parsedBody = closeDateSurveySchema.safeParse(req.body);

  if (!parsedParams.success || !parsedBody.success) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Date survey id and selected option are required.',
      },
    });
    return;
  }

  const id = parsedParams.data.id;
  const selectedOptionId = parsedBody.data.optionId;

  const survey = await mapDateSurvey(id);
  if (!survey) {
    res.status(404).json({
      data: null,
      error: { code: 'NOT_FOUND', message: 'Date survey not found.' },
    });
    return;
  }

  if (survey.status !== 'open') {
    res.status(422).json({
      data: null,
      error: { code: 'SURVEY_CLOSED', message: 'This survey is closed.' },
    });
    return;
  }

  const selectedOption = survey.options.find(
    (option) => option.id === selectedOptionId,
  );
  if (!selectedOption) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Selected option must belong to the survey.',
      },
    });
    return;
  }

  // Polls made before books were chosen at confirmation carry one themselves.
  const bookIds =
    parsedBody.data.bookIds ?? (survey.bookId === null ? [] : [survey.bookId]);
  const problem = await findBookProblem(bookIds, null);
  if (problem) {
    res.status(problem.status).json({
      data: null,
      error: { code: problem.code, message: problem.message },
    });
    return;
  }

  await db.batch([
    db.insert(meetingsTable).values({
      date: selectedOption.proposedDate,
      time: survey.time,
      location: survey.location,
      status: 'scheduled',
    }),
    db
      .update(dateSurveysTable)
      .set({
        status: 'closed',
        meetingId: sql`(select max(id) from ${meetingsTable})`,
        confirmedOptionId: selectedOptionId,
      })
      .where(eq(dateSurveysTable.id, id)),
    ...linkBooksToNewMeeting(bookIds),
  ]);

  const closed = (await mapDateSurvey(id))!;
  const meetingId = closed.meetingId!;
  const meeting = {
    id: meetingId,
    date: selectedOption.proposedDate,
    time: survey.time,
    location: survey.location,
    books: (await getMeetingBooks([meetingId])).get(meetingId) ?? [],
  };
  const emailed = parsedBody.data.notify
    ? await notifyMembers(
        (language) => meetingPlanned(meeting, env.clientUrl, language),
        { calendar: (language) => renderCalendar(meeting, language) },
      )
    : undefined;
  res.json({ data: { ...closed, emailed }, error: null });
});

export const dateSurveysRouter = router;
