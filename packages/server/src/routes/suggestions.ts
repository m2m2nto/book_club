import { and, asc, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { Router, type Response } from 'express';
import { z } from 'zod';

import type { SuggestionBrief } from '../../../shared/src/types.js';
import { db } from '../db/client.js';
import { suggestionMessagesTable, suggestionsTable } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';
import {
  areSuggestionsOn,
  askAssistant,
  AssistantError,
} from '../services/suggestion-assistant.js';

const MESSAGE_LENGTH = 2_000;
const MESSAGES_PER_CHAT = 20;
const MESSAGES_PER_DAY = 40;

const router = Router();

const idSchema = z.coerce.number().int().positive();
const messageSchema = z.object({
  text: z.string().trim().min(1).max(MESSAGE_LENGTH),
});

const fail = (res: Response, status: number, code: string, message: string) => {
  res.status(status).json({ data: null, error: { code, message } });
};
const notFound = (res: Response) =>
  fail(res, 404, 'NOT_FOUND', 'This suggestion does not exist.');

router.use(requireAuth, (_req, res, next) => {
  if (areSuggestionsOn()) next();
  else fail(res, 404, 'NOT_FOUND', 'Not found.');
});

const loadMessages = (suggestionId: number) =>
  db
    .select({
      id: suggestionMessagesTable.id,
      author: suggestionMessagesTable.author,
      text: suggestionMessagesTable.text,
    })
    .from(suggestionMessagesTable)
    .where(eq(suggestionMessagesTable.suggestionId, suggestionId))
    .orderBy(asc(suggestionMessagesTable.id))
    .all();

// Null for anyone else's, so nobody learns that it exists.
const loadOwn = async (id: unknown, userId: number) => {
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return null;
  const suggestion = await db
    .select()
    .from(suggestionsTable)
    .where(
      and(
        eq(suggestionsTable.id, parsed.data),
        eq(suggestionsTable.userId, userId),
      ),
    )
    .get();
  return suggestion
    ? { ...suggestion, messages: await loadMessages(suggestion.id) }
    : null;
};

type OwnSuggestion = NonNullable<Awaited<ReturnType<typeof loadOwn>>>;

const describe = ({ id, status, brief, messages }: OwnSuggestion) => ({
  id,
  status,
  messages,
  // Only what the member checks; the rest is for whoever builds it.
  summary: brief
    ? { type: brief.type, title: brief.title, ...brief.memberSummary }
    : null,
});

const isAtDailyLimit = async (userId: number) => {
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const recent = await db
    .select({ id: suggestionMessagesTable.id })
    .from(suggestionMessagesTable)
    .innerJoin(
      suggestionsTable,
      eq(suggestionsTable.id, suggestionMessagesTable.suggestionId),
    )
    .where(
      and(
        eq(suggestionsTable.userId, userId),
        eq(suggestionMessagesTable.author, 'member'),
        gte(suggestionMessagesTable.createdAt, yesterday),
      ),
    )
    .all();
  return recent.length >= MESSAGES_PER_DAY;
};

const refuseAtDailyLimit = (res: Response) =>
  fail(
    res,
    429,
    'DAILY_LIMIT',
    'You have reached today’s limit. Your draft is saved.',
  );

// Adds a message only if the chat has not moved on since `lastId`: two tabs or
// a double tap must not lead to two answers. An answer comes with its brief.
const addMessage = async (
  suggestionId: number,
  lastId: number,
  message:
    | { author: 'member'; text: string }
    | { author: 'assistant'; text: string; brief: SuggestionBrief | null },
) => {
  const now = new Date().toISOString();
  const isCurrent = sql`(
    (select status from suggestions where id = ${suggestionId}) = 'draft'
    and (select max(id) from suggestion_messages
         where suggestion_id = ${suggestionId}) = ${lastId}
  )`;
  // The message last, because it ends what the condition looks for.
  const [, added] = await db.batch([
    db
      .update(suggestionsTable)
      .set({
        updatedAt: now,
        ...(message.author === 'assistant' ? { brief: message.brief } : {}),
      })
      .where(and(eq(suggestionsTable.id, suggestionId), isCurrent)),
    db.run(sql`
      insert into suggestion_messages (suggestion_id, author, text, created_at)
      select ${suggestionId}, ${message.author}, ${message.text}, ${now}
      where ${isCurrent}
    `),
  ]);
  return added.rowsAffected > 0;
};

// Answers the member's last message, if it has no answer yet, and sends back
// the chat. A failure is part of the answer, because the message is saved.
const answer = async (id: number, user: Express.User, res: Response) => {
  const suggestion = await loadOwn(id, user.id);
  if (!suggestion) return notFound(res);
  const { messages, brief, status } = suggestion;
  const last = messages.at(-1);
  let problem: string | null = null;

  if (status === 'draft' && last?.author === 'member') {
    try {
      const reply = await askAssistant({
        messages,
        brief,
        language: user.language ?? 'en',
        mustFinish:
          messages.filter(({ author }) => author === 'member').length >=
          MESSAGES_PER_CHAT,
      });
      await addMessage(id, last.id, {
        author: 'assistant',
        text: reply.reply,
        brief: reply.brief,
      });
    } catch (error) {
      console.error(
        '[suggestions] No answer',
        error instanceof Error ? error.message : error,
      );
      problem =
        error instanceof AssistantError && error.isPaused
          ? 'Suggestions are paused until next month. Your draft is saved.'
          : 'The assistant could not answer. Your message is saved.';
    }
  }

  const current = await loadOwn(id, user.id);
  if (!current) return notFound(res);
  res.json({ data: { ...describe(current), problem }, error: null });
};

router.get('/', async (req, res) => {
  const own = await db
    .select({
      id: suggestionsTable.id,
      status: suggestionsTable.status,
      brief: suggestionsTable.brief,
      // Stands in for a title until there is one.
      opening: sql<string>`(
        select substr(text, 1, 80) from suggestion_messages
        where suggestion_id = "suggestions"."id" order by id limit 1
      )`,
    })
    .from(suggestionsTable)
    .where(eq(suggestionsTable.userId, req.user!.id))
    .orderBy(desc(suggestionsTable.id))
    .all();
  const club = await db
    .select({
      id: suggestionsTable.id,
      status: suggestionsTable.status,
      brief: suggestionsTable.brief,
    })
    .from(suggestionsTable)
    .where(inArray(suggestionsTable.status, ['approved', 'live']))
    .orderBy(desc(suggestionsTable.decidedAt), desc(suggestionsTable.id))
    .all();

  res.json({
    data: {
      own: own.map(({ brief, ...suggestion }) => ({
        ...suggestion,
        title: brief?.title ?? null,
        summary: brief?.summary ?? null,
      })),
      // Never who suggested it, the chat or the rest of the brief.
      club: club.map(({ id, status, brief }) => ({
        id,
        status,
        title: brief?.title ?? null,
        summary: brief?.summary ?? null,
      })),
    },
    error: null,
  });
});

router.get('/:id', async (req, res) => {
  const suggestion = await loadOwn(req.params.id, req.user!.id);
  if (!suggestion) return notFound(res);
  res.json({ data: { ...describe(suggestion), problem: null }, error: null });
});

const refuseMessage = (res: Response) =>
  fail(
    res,
    422,
    'VALIDATION_ERROR',
    'Write a message of up to 2,000 characters.',
  );

router.post('/', async (req, res) => {
  const body = messageSchema.safeParse(req.body);
  if (!body.success) return refuseMessage(res);
  if (await isAtDailyLimit(req.user!.id)) return refuseAtDailyLimit(res);

  const createdAt = new Date().toISOString();
  const [created] = await db.batch([
    db
      .insert(suggestionsTable)
      .values({ userId: req.user!.id, createdAt, updatedAt: createdAt })
      .returning({ id: suggestionsTable.id }),
    db.insert(suggestionMessagesTable).values({
      suggestionId: sql`last_insert_rowid()`,
      author: 'member',
      text: body.data.text,
      createdAt,
    }),
  ]);
  await answer(created[0]!.id, req.user!, res);
});

router.post('/:id/messages', async (req, res) => {
  const body = messageSchema.safeParse(req.body);
  if (!body.success) return refuseMessage(res);
  const suggestion = await loadOwn(req.params.id, req.user!.id);
  if (!suggestion) return notFound(res);
  const { id, messages, status } = suggestion;
  if (status !== 'draft') {
    return fail(res, 409, 'CONFLICT', 'This suggestion was already sent.');
  }
  if (
    messages.filter(({ author }) => author === 'member').length >=
    MESSAGES_PER_CHAT
  ) {
    return fail(
      res,
      409,
      'CHAT_LIMIT',
      'This chat is full. Send the summary, or start a new suggestion.',
    );
  }
  if (await isAtDailyLimit(req.user!.id)) return refuseAtDailyLimit(res);

  const last = messages.at(-1)!;
  if (
    last.author === 'member' ||
    !(await addMessage(id, last.id, {
      author: 'member',
      text: body.data.text,
    }))
  ) {
    return fail(res, 409, 'CONFLICT', 'Wait for the answer first.');
  }
  await answer(id, req.user!, res);
});

// Asks again after a failure.
router.post('/:id/answer', async (req, res) => {
  const id = idSchema.safeParse(req.params.id);
  if (!id.success) return notFound(res);
  await answer(id.data, req.user!, res);
});

router.post('/:id/send', async (req, res) => {
  const suggestion = await loadOwn(req.params.id, req.user!.id);
  if (!suggestion) return notFound(res);
  const sentAt = new Date().toISOString();
  // Only what the member is looking at: not while an answer is on its way.
  const sent = await db.run(sql`
    update suggestions
    set status = 'sent', sent_at = ${sentAt}, updated_at = ${sentAt}
    where id = ${suggestion.id} and status = 'draft' and brief is not null
      and (select max(id) from suggestion_messages
           where suggestion_id = ${suggestion.id}) = ${suggestion.messages.at(-1)!.id}
      and ${suggestion.messages.at(-1)!.author} = 'assistant'
  `);
  if (!sent.rowsAffected) {
    return fail(res, 409, 'CONFLICT', 'This suggestion cannot be sent yet.');
  }
  const current = await loadOwn(suggestion.id, req.user!.id);
  res.json({ data: { ...describe(current!), problem: null }, error: null });
});

router.delete('/:id', async (req, res) => {
  const suggestion = await loadOwn(req.params.id, req.user!.id);
  if (!suggestion) return notFound(res);
  if (suggestion.status !== 'draft') {
    return fail(res, 409, 'CONFLICT', 'This suggestion was already sent.');
  }
  const isDraft = sql`(select status from suggestions where id = ${suggestion.id}) = 'draft'`;
  await db.batch([
    db
      .delete(suggestionMessagesTable)
      .where(
        and(eq(suggestionMessagesTable.suggestionId, suggestion.id), isDraft),
      ),
    db
      .delete(suggestionsTable)
      .where(
        and(
          eq(suggestionsTable.id, suggestion.id),
          eq(suggestionsTable.status, 'draft'),
        ),
      ),
  ]);
  res.json({ data: { success: true }, error: null });
});

export const suggestionsRouter = router;
