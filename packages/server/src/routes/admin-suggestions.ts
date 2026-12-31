import { and, desc, eq, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { Router, type Response } from 'express';
import { z } from 'zod';

import {
  suggestionApproved,
  suggestionDeclined,
  suggestionQuestion,
} from '../../../shared/src/messages.js';
import { db } from '../db/client.js';
import { suggestionsTable, usersTable } from '../db/schema.js';
import { env } from '../env.js';
import { requireAdmin } from '../middleware/auth.js';
import { notifyMembers } from '../services/notifications.js';
import { areSuggestionsOn } from '../services/suggestion-assistant.js';
import {
  issueUrl,
  publishIssue,
  toIssueText,
} from '../services/suggestion-issues.js';
import { loadMessages, openingOf } from './suggestions.js';

const router = Router();

const text = (max: number) => z.string().trim().min(1).max(max);
const idSchema = z.coerce.number().int().positive();
const questionSchema = z.object({ text: text(2_000) });
const declineSchema = z.object({ reason: text(1_000) });
const approveSchema = z.object({
  title: z.object({ en: text(200), fr: text(200) }),
  summary: z.object({ en: text(500), fr: text(500) }),
  text: text(20_000),
  // Set after the warning about names.
  allowNames: z.boolean().optional().default(false),
});

const fail = (res: Response, status: number, code: string, message: string) => {
  res.status(status).json({ data: null, error: { code, message } });
};

router.use(requireAdmin, (_req, res, next) => {
  if (areSuggestionsOn()) next();
  else fail(res, 404, 'NOT_FOUND', 'Not found.');
});

const columns = {
  id: suggestionsTable.id,
  status: suggestionsTable.status,
  brief: suggestionsTable.brief,
  userId: suggestionsTable.userId,
  author: usersTable.name,
  sentAt: suggestionsTable.sentAt,
  createdAt: suggestionsTable.createdAt,
  declineReason: suggestionsTable.declineReason,
  issueNumber: suggestionsTable.issueNumber,
  opening: openingOf,
};

// A draft is its author's alone, so it does not exist here.
const isSent = ne(suggestionsTable.status, 'draft');

const load = async (id: unknown) => {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return null;
  const suggestion = await db
    .select(columns)
    .from(suggestionsTable)
    .innerJoin(usersTable, eq(usersTable.id, suggestionsTable.userId))
    .where(and(eq(suggestionsTable.id, parsed.data), isSent))
    .get();
  return suggestion ?? null;
};
type Loaded = NonNullable<Awaited<ReturnType<typeof load>>>;

const notFound = (res: Response) =>
  fail(res, 404, 'NOT_FOUND', 'This suggestion does not exist.');
const alreadyDecided = (res: Response) =>
  fail(res, 409, 'CONFLICT', 'This suggestion is not waiting for a decision.');

const respond = async (res: Response, id: number) => {
  const { brief, userId: _userId, ...suggestion } = (await load(id))!;
  res.json({
    data: {
      ...suggestion,
      type: brief?.type ?? null,
      title: brief?.title ?? null,
      summary: brief?.summary ?? null,
      text: brief ? (brief.issueText ?? toIssueText(brief)) : null,
      issueUrl: suggestion.issueNumber
        ? issueUrl(suggestion.issueNumber)
        : null,
      messages: await loadMessages(id),
    },
    error: null,
  });
};

const tell = (
  { id, userId, brief, opening }: Loaded,
  message: typeof suggestionApproved,
) =>
  notifyMembers(
    (language) =>
      message(
        { id, title: brief?.title[language] ?? opening },
        env.clientUrl,
        language,
      ),
    { only: [userId] },
  );

router.get('/', async (_req, res) => {
  const suggestions = await db
    .select(columns)
    .from(suggestionsTable)
    .innerJoin(usersTable, eq(usersTable.id, suggestionsTable.userId))
    .where(isSent)
    .orderBy(desc(suggestionsTable.sentAt), desc(suggestionsTable.id))
    .all();
  res.json({
    data: suggestions.map(({ id, status, brief, author, sentAt, opening }) => ({
      id,
      status,
      author,
      sentAt,
      opening,
      type: brief?.type ?? null,
      title: brief?.title ?? null,
    })),
    error: null,
  });
});

router.get('/:id', async (req, res) => {
  const suggestion = await load(req.params.id);
  if (!suggestion) return notFound(res);
  await respond(res, suggestion.id);
});

// While an approval is talking to GitHub, `decidedAt` is already set. A claim
// that never finished lapses after two minutes.
const isUnclaimed = () =>
  or(
    isNull(suggestionsTable.decidedAt),
    lt(
      suggestionsTable.decidedAt,
      new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    ),
  );

router.post('/:id/question', async (req, res) => {
  const body = questionSchema.safeParse(req.body);
  if (!body.success) {
    return fail(
      res,
      422,
      'VALIDATION_ERROR',
      'Write a message of up to 2,000 characters.',
    );
  }
  const suggestion = await load(req.params.id);
  if (!suggestion) return notFound(res);

  const { id } = suggestion;
  const now = new Date().toISOString();
  const isOpen = and(eq(suggestionsTable.status, 'sent'), isUnclaimed());
  // The status last, because it ends what the condition looks for.
  const [asked] = await db.batch([
    db.run(sql`
      insert into suggestion_messages (suggestion_id, author, text, created_at)
      select ${id}, 'admin', ${body.data.text}, ${now}
      from suggestions where id = ${id} and ${isOpen}
    `),
    db
      .update(suggestionsTable)
      .set({ status: 'question', decidedAt: null, updatedAt: now })
      .where(and(eq(suggestionsTable.id, id), isOpen)),
  ]);
  if (!asked.rowsAffected) return alreadyDecided(res);

  await tell(suggestion, (info, siteUrl, language) =>
    suggestionQuestion(
      { ...info, question: body.data.text },
      siteUrl,
      language,
    ),
  );
  await respond(res, id);
});

router.post('/:id/decline', async (req, res) => {
  const body = declineSchema.safeParse(req.body);
  if (!body.success) {
    return fail(res, 422, 'VALIDATION_ERROR', 'Give a reason.');
  }
  const suggestion = await load(req.params.id);
  if (!suggestion) return notFound(res);

  const now = new Date().toISOString();
  const declined = await db
    .update(suggestionsTable)
    .set({
      status: 'declined',
      declineReason: body.data.reason,
      decidedByUserId: req.user!.id,
      decidedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(suggestionsTable.id, suggestion.id),
        inArray(suggestionsTable.status, ['sent', 'question']),
        isUnclaimed(),
      ),
    )
    .run();
  if (!declined.rowsAffected) return alreadyDecided(res);

  await tell(suggestion, (info, siteUrl, language) =>
    suggestionDeclined(
      { ...info, reason: body.data.reason },
      siteUrl,
      language,
    ),
  );
  await respond(res, suggestion.id);
});

// Names and addresses of members in a text, as whole words. Only a warning:
// a name can also be an ordinary word.
const findNames = async (content: string) => {
  const members = await db
    .select({ name: usersTable.name, email: usersTable.email })
    .from(usersTable)
    .all();
  // A character after the name may be an apostrophe, as in "Marta's".
  const isNamed = (name: string) =>
    new RegExp(
      `(?<!\\p{L})${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\p{L})`,
      'u',
    ).test(content);
  const names = members
    .flatMap(({ name }) => name.split(/\s+/))
    .filter((name) => name.length > 1 && isNamed(name));
  const emails = content.match(/[^\s<>()]+@[^\s<>()]+\.\p{L}+/gu) ?? [];
  return [...new Set([...names, ...emails])];
};

router.post('/:id/approve', async (req, res) => {
  const body = approveSchema.safeParse(req.body);
  if (!body.success) {
    return fail(
      res,
      422,
      'VALIDATION_ERROR',
      'Fill in both titles, both summaries and the text.',
    );
  }
  const suggestion = await load(req.params.id);
  if (!suggestion) return notFound(res);
  const { id, brief } = suggestion;
  if (suggestion.status !== 'sent' || !brief) return alreadyDecided(res);

  const { title, summary, text: issueText, allowNames } = body.data;
  if (!allowNames) {
    const names = await findNames(
      [title.en, title.fr, summary.en, summary.fr, issueText].join('\n'),
    );
    if (names.length) {
      return fail(
        res,
        409,
        'NAMES_FOUND',
        `This text may name someone: ${names.join(', ')}.`,
      );
    }
  }

  const now = new Date().toISOString();
  const claimed = await db
    .update(suggestionsTable)
    .set({ decidedAt: now, decidedByUserId: req.user!.id })
    .where(
      and(
        eq(suggestionsTable.id, id),
        eq(suggestionsTable.status, 'sent'),
        isUnclaimed(),
      ),
    )
    .run();
  if (!claimed.rowsAffected) return alreadyDecided(res);
  const isOurs = and(
    eq(suggestionsTable.id, id),
    eq(suggestionsTable.status, 'sent'),
    eq(suggestionsTable.decidedAt, now),
  );

  let issueNumber: number;
  try {
    issueNumber = await publishIssue({
      id,
      createdAt: suggestion.createdAt,
      title: title.en,
      summary: summary.en,
      text: issueText,
    });
  } catch (error) {
    console.error(
      '[suggestions] No issue',
      error instanceof Error ? error.message : error,
    );
    await db
      .update(suggestionsTable)
      .set({ decidedAt: null, decidedByUserId: null })
      .where(isOurs)
      .run();
    return fail(
      res,
      424,
      'GITHUB_FAILED',
      'GitHub did not accept it, so it is not approved. Try again, or check the GitHub token.',
    );
  }

  const approvedBrief = { ...brief, title, summary, issueText };
  await db
    .update(suggestionsTable)
    .set({
      status: 'approved',
      brief: approvedBrief,
      issueNumber,
      updatedAt: now,
    })
    .where(isOurs)
    .run();
  await tell({ ...suggestion, brief: approvedBrief }, suggestionApproved);
  await respond(res, id);
});

export const adminSuggestionsRouter = router;
