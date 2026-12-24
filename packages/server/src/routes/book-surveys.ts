import { and, desc, eq, inArray, ne, sql } from 'drizzle-orm';
import { Router, type Response } from 'express';
import { z } from 'zod';

import {
  booksChosen,
  suggestionsOpened,
  votingOpened,
} from '../../../shared/src/messages.js';
import { db } from '../db/client.js';
import {
  bookSurveyOptionsTable,
  bookSurveyVotesTable,
  bookSurveysTable,
  booksTable,
} from '../db/schema.js';
import { env } from '../env.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { notifyMembers } from '../services/notifications.js';

// A book survey is the club's yearly session: members suggest books, then
// vote, and the books with the most points become the reading list.
// Each member votes for up to 5 books, giving 1 to 5 points, each once.
const VOTES_PER_MEMBER = 5;
const BOOKS_PER_YEAR = 12;

const router = Router();

const idSchema = z.coerce.number().int().positive();
const closesAtSchema = z.string().datetime({ offset: true });
const notifySchema = z.boolean().optional().default(false);
const createSessionSchema = z.object({
  title: z.string().trim().min(1).max(200),
  closesAt: closesAtSchema,
  bookIds: z.array(idSchema).optional().default([]),
  notify: notifySchema,
});
const openVotingSchema = z.object({
  closesAt: closesAtSchema,
  notify: notifySchema,
});
const suggestionSchema = z.object({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).nullish(),
  coverUrl: z.union([z.string().trim().url(), z.literal('')]).nullish(),
  openLibraryId: z.string().trim().max(200).nullish(),
});
const voteSchema = z.object({
  votes: z.array(z.object({ optionId: idSchema, points: idSchema })).min(1),
});
const resolveTieSchema = z.object({
  bookIds: z.array(idSchema).min(1),
  notify: notifySchema,
});

const fail = (res: Response, status: number, code: string, message: string) => {
  res.status(status).json({ data: null, error: { code, message } });
};

const isPast = (closesAt: string) => new Date(closesAt).getTime() < Date.now();

// The books with the most points win. Books sharing the last places are returned as
// tied, with the number of places left for them.
export const countWinners = (
  options: Array<{ bookId: number; score: number }>,
  winnerCount: number,
) => {
  if (options.length <= winnerCount) {
    return { winners: options.map((o) => o.bookId), tied: [], seats: 0 };
  }

  const ranked = [...options].sort((a, b) => b.score - a.score);
  const cutoff = ranked[winnerCount - 1]!.score;
  if (ranked[winnerCount]!.score < cutoff) {
    return {
      winners: ranked.slice(0, winnerCount).map((o) => o.bookId),
      tied: [],
      seats: 0,
    };
  }

  const winners = ranked.filter((o) => o.score > cutoff).map((o) => o.bookId);
  return {
    winners,
    tied: ranked.filter((o) => o.score === cutoff).map((o) => o.bookId),
    seats: winnerCount - winners.length,
  };
};

const loadSession = async (surveyId: number) => {
  const survey = await db
    .select()
    .from(bookSurveysTable)
    .where(eq(bookSurveysTable.id, surveyId))
    .get();
  if (!survey) return null;

  const options = await db
    .select({
      id: bookSurveyOptionsTable.id,
      bookId: bookSurveyOptionsTable.bookId,
      chosen: bookSurveyOptionsTable.chosen,
      title: booksTable.title,
      author: booksTable.author,
      coverUrl: booksTable.coverUrl,
      description: booksTable.description,
      suggestedByUserId: booksTable.suggestedByUserId,
    })
    .from(bookSurveyOptionsTable)
    .innerJoin(booksTable, eq(booksTable.id, bookSurveyOptionsTable.bookId))
    .where(eq(bookSurveyOptionsTable.surveyId, surveyId))
    .all();
  const votes = await db
    .select()
    .from(bookSurveyVotesTable)
    .where(eq(bookSurveyVotesTable.surveyId, surveyId))
    .all();

  return {
    survey,
    votes,
    options: options.map((option) => ({
      ...option,
      score: votes
        .filter((vote) => vote.surveyOptionId === option.id)
        .reduce((total, vote) => total + vote.rank, 0),
    })),
  };
};

// Scores stay hidden, even from the admin, until voting is closed.
const mapSession = async (surveyId: number, viewerId: number) => {
  const session = await loadSession(surveyId);
  if (!session) return null;

  const { survey, votes, options } = session;
  const showScores =
    survey.status === 'closed' || survey.status === 'tie-break-required';
  const { tied, seats } =
    survey.status === 'tie-break-required'
      ? countWinners(options, survey.winnerCount)
      : { tied: [], seats: 0 };

  return {
    ...survey,
    voterCount: new Set(votes.map((vote) => vote.userId)).size,
    myVotes: votes
      .filter((vote) => vote.userId === viewerId)
      .map((vote) => ({ optionId: vote.surveyOptionId, points: vote.rank })),
    options: options
      .sort(
        (a, b) =>
          (showScores ? b.score - a.score : 0) ||
          a.title.localeCompare(b.title),
      )
      .map((option) => ({
        ...option,
        score: showScores ? option.score : null,
      })),
    tieBreak: seats ? { seats, bookIds: tied } : null,
  };
};

const closeSession = async (
  surveyId: number,
  winningBookIds: number[],
  adminId: number,
) => {
  await db.batch([
    db
      .update(bookSurveysTable)
      .set({ status: 'closed', resolvedByUserId: adminId })
      .where(eq(bookSurveysTable.id, surveyId)),
    db
      .update(bookSurveyOptionsTable)
      .set({ chosen: true })
      .where(
        and(
          eq(bookSurveyOptionsTable.surveyId, surveyId),
          inArray(bookSurveyOptionsTable.bookId, winningBookIds),
        ),
      ),
    db
      .update(booksTable)
      .set({ status: 'pipeline' })
      .where(inArray(booksTable.id, winningBookIds)),
  ]);
};

router.get('/', requireAuth, async (req, res) => {
  const rows = await db
    .select({ id: bookSurveysTable.id })
    .from(bookSurveysTable)
    .orderBy(desc(bookSurveysTable.id))
    .all();
  const sessions = await Promise.all(
    rows.map(({ id }) => mapSession(id, req.user!.id)),
  );

  res.json({ data: sessions, error: null });
});

router.get('/:id', requireAuth, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const session = id.success ? await mapSession(id.data, req.user!.id) : null;
  if (!session) {
    fail(res, 404, 'NOT_FOUND', 'Yearly session not found.');
    return;
  }

  res.json({ data: session, error: null });
});

router.post('/', requireAdmin, async (req, res) => {
  const body = createSessionSchema.safeParse(req.body);
  if (!body.success) {
    fail(res, 422, 'VALIDATION_ERROR', 'A title and a deadline are required.');
    return;
  }

  const { title, closesAt } = body.data;
  const bookIds = [...new Set(body.data.bookIds)];

  const active = await db
    .select({ id: bookSurveysTable.id })
    .from(bookSurveysTable)
    .where(ne(bookSurveysTable.status, 'closed'))
    .get();
  if (active) {
    fail(
      res,
      422,
      'SESSION_ACTIVE',
      'Finish the current session before starting another.',
    );
    return;
  }

  if (bookIds.length) {
    const available = await db.$count(
      booksTable,
      and(inArray(booksTable.id, bookIds), eq(booksTable.status, 'wishlist')),
    );
    if (available !== bookIds.length) {
      fail(
        res,
        422,
        'VALIDATION_ERROR',
        'Only books that were not chosen yet can be added.',
      );
      return;
    }
  }

  const [[created]] = await db.batch([
    db
      .insert(bookSurveysTable)
      .values({
        title,
        closesAt,
        maxVotes: VOTES_PER_MEMBER,
        winnerCount: BOOKS_PER_YEAR,
        createdByUserId: req.user!.id,
        status: 'suggesting',
      })
      .returning({ id: bookSurveysTable.id }),
    ...(bookIds.length
      ? [
          db.insert(bookSurveyOptionsTable).values(
            bookIds.map((bookId) => ({
              surveyId: sql`(select max(id) from ${bookSurveysTable})`,
              bookId,
            })),
          ),
        ]
      : []),
  ]);

  const session = (await mapSession(created!.id, req.user!.id))!;
  const emailed = body.data.notify
    ? await notifyMembers((language) =>
        suggestionsOpened(session, env.clientUrl, language),
      )
    : undefined;
  res.status(201).json({ data: { ...session, emailed }, error: null });
});

router.post('/:id/suggestions', requireAuth, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const body = suggestionSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    fail(res, 422, 'VALIDATION_ERROR', 'Title and author are required.');
    return;
  }

  const session = await loadSession(id.data);
  if (!session) {
    fail(res, 404, 'NOT_FOUND', 'Yearly session not found.');
    return;
  }
  // The admin can still add a late suggestion until voting opens.
  if (
    session.survey.status !== 'suggesting' ||
    (isPast(session.survey.closesAt) && req.user!.role !== 'admin')
  ) {
    fail(res, 422, 'SUGGESTIONS_CLOSED', 'Suggestions are closed.');
    return;
  }

  const { title, author } = body.data;
  const known = await db
    .select()
    .from(booksTable)
    .where(
      and(
        sql`lower(${booksTable.title}) = lower(${title})`,
        sql`lower(${booksTable.author}) = lower(${author})`,
      ),
    )
    .get();
  if (known && session.options.some((option) => option.bookId === known.id)) {
    fail(
      res,
      422,
      'ALREADY_SUGGESTED',
      'Someone has already suggested this book.',
    );
    return;
  }
  if (known && known.status !== 'wishlist') {
    fail(
      res,
      422,
      'ALREADY_CHOSEN',
      'The club has already read or planned this book.',
    );
    return;
  }

  if (known) {
    await db.batch([
      db
        .update(booksTable)
        .set({ suggestedByUserId: req.user!.id, proposedBy: null })
        .where(eq(booksTable.id, known.id)),
      db
        .insert(bookSurveyOptionsTable)
        .values({ surveyId: id.data, bookId: known.id }),
    ]);
  } else {
    await db.batch([
      db.insert(booksTable).values({
        title,
        author,
        description: body.data.description || null,
        coverUrl: body.data.coverUrl || null,
        openLibraryId: body.data.openLibraryId || null,
        status: 'wishlist',
        suggestedByUserId: req.user!.id,
      }),
      db.insert(bookSurveyOptionsTable).values({
        surveyId: id.data,
        bookId: sql`(select max(id) from ${booksTable})`,
      }),
    ]);
  }

  res
    .status(201)
    .json({ data: await mapSession(id.data, req.user!.id), error: null });
});

router.delete('/:id/suggestions/:optionId', requireAuth, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const optionId = idSchema.safeParse(req.params.optionId);
  const session = id.success ? await loadSession(id.data) : null;
  const option = session?.options.find((item) => item.id === optionId.data);
  if (!session || !option) {
    fail(res, 404, 'NOT_FOUND', 'Suggestion not found.');
    return;
  }
  if (req.user!.role !== 'admin' && option.suggestedByUserId !== req.user!.id) {
    fail(res, 403, 'FORBIDDEN', 'You can only remove your own suggestions.');
    return;
  }
  if (session.survey.status !== 'suggesting') {
    fail(res, 422, 'SUGGESTIONS_CLOSED', 'Suggestions are closed.');
    return;
  }

  await db
    .delete(bookSurveyOptionsTable)
    .where(eq(bookSurveyOptionsTable.id, option.id))
    .run();
  res.json({
    data: await mapSession(session.survey.id, req.user!.id),
    error: null,
  });
});

router.patch('/:id/open-voting', requireAdmin, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const body = openVotingSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    fail(res, 422, 'VALIDATION_ERROR', 'A voting deadline is required.');
    return;
  }

  const session = await loadSession(id.data);
  if (!session) {
    fail(res, 404, 'NOT_FOUND', 'Yearly session not found.');
    return;
  }
  if (session.survey.status !== 'suggesting') {
    fail(res, 422, 'VOTING_OPEN', 'Voting has already been opened.');
    return;
  }
  if (!session.options.length) {
    fail(res, 422, 'NO_SUGGESTIONS', 'Add at least one suggestion first.');
    return;
  }

  await db
    .update(bookSurveysTable)
    .set({ status: 'open', closesAt: body.data.closesAt })
    .where(eq(bookSurveysTable.id, id.data))
    .run();

  const opened = (await mapSession(id.data, req.user!.id))!;
  const emailed = body.data.notify
    ? await notifyMembers((language) =>
        votingOpened(opened, env.clientUrl, language),
      )
    : undefined;
  res.json({ data: { ...opened, emailed }, error: null });
});

router.post('/:id/vote', requireAuth, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const body = voteSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    fail(res, 422, 'VALIDATION_ERROR', 'Give points to at least one book.');
    return;
  }

  const session = await loadSession(id.data);
  if (!session) {
    fail(res, 404, 'NOT_FOUND', 'Yearly session not found.');
    return;
  }
  const { survey, options } = session;
  if (survey.status !== 'open' || isPast(survey.closesAt)) {
    fail(res, 422, 'SURVEY_CLOSED', 'Voting is closed.');
    return;
  }

  const { votes } = body.data;
  const userId = req.user!.id;
  if (
    votes.some(({ points }) => points > survey.maxVotes) ||
    new Set(votes.map(({ points }) => points)).size !== votes.length ||
    new Set(votes.map(({ optionId }) => optionId)).size !== votes.length ||
    votes.some(({ optionId }) => !options.some((o) => o.id === optionId))
  ) {
    fail(
      res,
      422,
      'VALIDATION_ERROR',
      `Give 1 to ${survey.maxVotes} points to different books, using each number once.`,
    );
    return;
  }
  if (
    options.some(
      (option) =>
        option.suggestedByUserId === userId &&
        votes.some(({ optionId }) => optionId === option.id),
    )
  ) {
    fail(res, 422, 'OWN_SUGGESTION', 'You cannot vote for your own books.');
    return;
  }

  // Saving again replaces the earlier votes.
  await db.batch([
    db
      .delete(bookSurveyVotesTable)
      .where(
        and(
          eq(bookSurveyVotesTable.surveyId, id.data),
          eq(bookSurveyVotesTable.userId, userId),
        ),
      ),
    db.insert(bookSurveyVotesTable).values(
      votes.map(({ optionId, points }) => ({
        surveyId: id.data,
        surveyOptionId: optionId,
        userId,
        rank: points,
      })),
    ),
  ]);

  res
    .status(201)
    .json({ data: await mapSession(id.data, userId), error: null });
});

router.patch('/:id/close', requireAdmin, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const session = id.success ? await loadSession(id.data) : null;
  if (!session) {
    fail(res, 404, 'NOT_FOUND', 'Yearly session not found.');
    return;
  }
  const { survey, options } = session;
  if (survey.status !== 'open') {
    fail(res, 422, 'SURVEY_CLOSED', 'Voting is not open.');
    return;
  }

  const { winners, seats } = countWinners(options, survey.winnerCount);
  if (seats) {
    await db
      .update(bookSurveysTable)
      .set({ status: 'tie-break-required' })
      .where(eq(bookSurveysTable.id, survey.id))
      .run();
  } else {
    await closeSession(survey.id, winners, req.user!.id);
  }

  const closed = (await mapSession(survey.id, req.user!.id))!;
  // With a tie there is no result yet; settling it sends the email.
  const emailed =
    req.body?.notify === true && !seats
      ? await notifyMembers((language) =>
          booksChosen(closed, env.clientUrl, language),
        )
      : undefined;
  res.json({ data: { ...closed, emailed }, error: null });
});

router.patch('/:id/resolve-tie', requireAdmin, async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  const body = resolveTieSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    fail(res, 422, 'VALIDATION_ERROR', 'Choose which tied books to add.');
    return;
  }

  const session = await loadSession(id.data);
  if (!session) {
    fail(res, 404, 'NOT_FOUND', 'Yearly session not found.');
    return;
  }
  const { survey, options } = session;
  if (survey.status !== 'tie-break-required') {
    fail(res, 422, 'NO_TIE', 'There is no tie to settle.');
    return;
  }

  const { winners, tied, seats } = countWinners(options, survey.winnerCount);
  const picked = new Set(body.data.bookIds);
  if (picked.size !== seats || [...picked].some((b) => !tied.includes(b))) {
    fail(
      res,
      422,
      'VALIDATION_ERROR',
      `Choose exactly ${seats} of the tied books.`,
    );
    return;
  }

  await closeSession(survey.id, [...winners, ...picked], req.user!.id);

  const closed = (await mapSession(survey.id, req.user!.id))!;
  const emailed = body.data.notify
    ? await notifyMembers((language) =>
        booksChosen(closed, env.clientUrl, language),
      )
    : undefined;
  res.json({ data: { ...closed, emailed }, error: null });
});

export const bookSurveysRouter = router;
