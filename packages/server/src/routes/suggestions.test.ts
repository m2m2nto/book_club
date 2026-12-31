import { eq } from 'drizzle-orm';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SuggestionBrief } from '../../../shared/src/types.js';
import { db } from '../db/client.js';
import {
  suggestionMessagesTable,
  suggestionsTable,
  usersTable,
} from '../db/schema.js';
import { resetDatabase } from '../db/test-cleanup.js';
import { env } from '../env.js';
import { settingsRouter } from './settings.js';
import { suggestionsRouter } from './suggestions.js';

const createApp = (user?: Express.User) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { isAuthenticated: () => Boolean(user), user });
    next();
  });
  app.use('/settings', settingsRouter);
  app.use('/suggestions', suggestionsRouter);
  return app;
};

const brief: SuggestionBrief = {
  type: 'idea',
  title: { en: 'Bring guests', fr: 'Venir avec des invités' },
  summary: { en: 'Say how many guests.', fr: 'Indique tes invités.' },
  memberSummary: {
    wanted: 'Say how many guests I bring',
    why: 'The host plans chairs',
    worksWhen: 'Everyone sees my guests',
  },
  today: 'SECRET-TODAY',
  wanted: 'Guests can be counted.',
  why: 'Chairs.',
  acceptanceCriteria: ['The meeting page shows guests.'],
  outOfScope: [],
  openQuestions: ['Is there a maximum?'],
  steps: null,
};

type Reply = { status?: number; body: unknown };
const openAi = (answer: unknown, status = 'completed'): Reply => ({
  body: {
    status,
    output: [
      { type: 'reasoning' },
      {
        type: 'message',
        content: [{ type: 'output_text', text: JSON.stringify(answer) }],
      },
    ],
  },
});
const question = openAi({ reply: 'Who is it for?', brief: null });
const summary = openAi({ reply: 'Is this right?', brief });

describe('suggestions', () => {
  let users: Array<typeof usersTable.$inferSelect>;
  let member: ReturnType<typeof createApp>;
  let other: ReturnType<typeof createApp>;
  let admin: ReturnType<typeof createApp>;
  let next: Reply;
  const settings = { ...env };
  const fetchMock = vi.fn(
    async (_url: string, _init: RequestInit) =>
      new Response(JSON.stringify(next.body), { status: next.status ?? 200 }),
  );
  const lastRequest = () =>
    JSON.parse(fetchMock.mock.lastCall![1].body as string);

  beforeEach(async () => {
    await resetDatabase();
    Object.assign(env, {
      openaiApiKey: 'key',
      githubToken: 'token',
      githubRepository: 'club/app',
    });
    next = question;
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    users = await db
      .insert(usersTable)
      .values([
        { email: 'marta@example.com', name: 'Marta Surname', language: 'fr' },
        { email: 'other@example.com', name: 'Other' },
        { email: 'admin@example.com', name: 'Admin', role: 'admin' },
      ])
      .returning()
      .all();
    [member, other, admin] = users.map((user) => createApp(user)) as [
      typeof member,
      typeof other,
      typeof admin,
    ];
  });

  afterEach(() => {
    Object.assign(env, settings);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const start = async (text = 'I want guests') =>
    (await request(member).post('/suggestions').send({ text })).body.data;
  const say = (id: number, text: string, app = member) =>
    request(app).post(`/suggestions/${id}/messages`).send({ text });
  const texts = (data: { messages: Array<{ text: string }> }) =>
    data.messages.map((message) => message.text);

  it('is absent until every setting is there', async () => {
    for (const name of ['openaiApiKey', 'githubToken', 'githubRepository']) {
      Object.assign(env, { [name]: undefined });
      expect((await request(member).get('/suggestions')).status).toBe(404);
      const { body } = await request(member).get('/settings');
      expect(body.data.suggestionsOn).toBe(false);
      Object.assign(env, { [name]: 'set' });
    }
    expect((await request(member).get('/suggestions')).status).toBe(200);
    const { body } = await request(member).get('/settings');
    expect(body.data.suggestionsOn).toBe(true);
    expect((await request(createApp()).get('/suggestions')).status).toBe(401);
  });

  it('goes from a first message to a sent suggestion', async () => {
    const draft = await start();
    expect(draft).toMatchObject({
      status: 'draft',
      summary: null,
      problem: null,
    });
    expect(texts(draft)).toEqual(['I want guests', 'Who is it for?']);
    const send = () => request(member).post(`/suggestions/${draft.id}/send`);
    expect((await send()).status).toBe(409);

    next = summary;
    const ready = (await say(draft.id, 'Everyone')).body.data;
    expect(ready.summary).toEqual({
      type: 'idea',
      title: brief.title,
      ...brief.memberSummary,
    });

    expect((await send()).body.data.status).toBe('sent');
    expect((await send()).status).toBe(409);
    expect((await say(draft.id, 'One more')).status).toBe(409);
    const removed = await request(member).delete(`/suggestions/${draft.id}`);
    expect(removed.status).toBe(409);
  });

  it('tells OpenAI the chat and nothing about the member', async () => {
    const { id } = await start();
    next = summary;
    await say(id, 'Everyone');
    await say(id, 'Not quite');

    const sent = lastRequest();
    expect(fetchMock.mock.lastCall![0]).toBe(
      'https://api.openai.com/v1/responses',
    );
    expect(sent.store).toBe(false);
    expect(sent.text.format).toMatchObject({
      type: 'json_schema',
      strict: true,
    });
    expect(sent.input.slice(0, 3)).toEqual([
      { role: 'user', content: 'I want guests' },
      { role: 'assistant', content: 'Who is it for?' },
      { role: 'user', content: 'Everyone' },
    ]);
    // So a correction can refer to the summary on screen.
    expect(sent.input.at(-1).content).toContain('Guests can be counted.');
    expect(sent.instructions).toContain('French');
    expect(JSON.stringify(sent)).not.toMatch(/Marta|Surname|marta@/);
  });

  it('takes a summary away when the assistant asks again', async () => {
    next = summary;
    const { id } = await start();
    next = question;
    const { body } = await say(id, 'Actually, something else');
    expect(body.data.summary).toBeNull();
    const sent = await request(member).post(`/suggestions/${id}/send`);
    expect(sent.status).toBe(409);
  });

  it.each<[string, Reply]>([
    ['an error', { status: 500, body: {} }],
    ['too little credit', { status: 429, body: { error: { code: 'x' } } }],
    ['an answer cut short', openAi({ reply: 'Hm', brief: null }, 'incomplete')],
    ['the wrong shape', openAi({ reply: 'Hm', brief: { type: 'idea' } })],
    [
      'a refusal',
      {
        body: {
          status: 'completed',
          output: [{ type: 'message', content: [{ type: 'refusal' }] }],
        },
      },
    ],
  ])('keeps the message after %s, and can ask again', async (_name, reply) => {
    next = reply;
    const draft = await start();
    expect(draft.problem).toBe(
      'The assistant could not answer. Your message is saved.',
    );
    expect(texts(draft)).toEqual(['I want guests']);
    expect((await say(draft.id, 'Hello?')).status).toBe(409);

    next = question;
    const again = () => request(member).post(`/suggestions/${draft.id}/answer`);
    expect((await again()).body.data.problem).toBeNull();
    // Nothing left to answer.
    expect(texts((await again()).body.data)).toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('says so when the monthly spending limit is reached', async () => {
    next = {
      status: 429,
      body: { error: { code: 'project_spend_limit_exceeded' } },
    };
    expect((await start()).problem).toBe(
      'Suggestions are paused until next month. Your draft is saved.',
    );
  });

  it('gives one answer when asked twice at once', async () => {
    next = { status: 500, body: {} };
    const { id } = await start();
    next = question;
    await Promise.all(
      [1, 2].map(() => request(member).post(`/suggestions/${id}/answer`)),
    );
    const { body } = await request(member).get(`/suggestions/${id}`);
    expect(texts(body.data)).toHaveLength(2);
  });

  it('keeps the draft out of reach of everyone else', async () => {
    next = summary;
    const { id } = await start();
    for (const app of [other, admin]) {
      const answers = await Promise.all([
        request(app).get(`/suggestions/${id}`),
        say(id, 'Mine now', app),
        request(app).post(`/suggestions/${id}/answer`),
        request(app).post(`/suggestions/${id}/send`),
        request(app).delete(`/suggestions/${id}`),
      ]);
      expect(answers.map(({ status }) => status)).toEqual(Array(5).fill(404));
      const { body } = await request(app).get('/suggestions');
      expect(body.data).toEqual({ own: [], club: [] });
    }
  });

  it('shows the club only the title and summary of approved ones', async () => {
    next = summary;
    const { id } = await start('My private words');
    const list = async (app: typeof member) =>
      (await request(app).get('/suggestions')).body.data;
    expect((await list(member)).own).toEqual([
      {
        id,
        status: 'draft',
        opening: 'My private words',
        declineReason: null,
        question: null,
        title: brief.title,
        summary: brief.summary,
      },
    ]);

    for (const [status, shown] of [
      ['sent', 0],
      ['question', 0],
      ['declined', 0],
      ['approved', 1],
      ['live', 1],
    ] as const) {
      await db
        .update(suggestionsTable)
        .set({ status })
        .where(eq(suggestionsTable.id, id))
        .run();
      const { own, club } = await list(other);
      expect(own).toEqual([]);
      expect(club).toEqual(
        shown
          ? [{ id, status, title: brief.title, summary: brief.summary }]
          : [],
      );
    }
  });

  it('deletes a draft with its chat', async () => {
    const { id } = await start();
    const removed = await request(member).delete(`/suggestions/${id}`);
    expect(removed.status).toBe(200);
    expect(await db.select().from(suggestionsTable).all()).toEqual([]);
    expect(await db.select().from(suggestionMessagesTable).all()).toEqual([]);
  });

  it('refuses empty and very long messages', async () => {
    for (const text of ['  ', 'a'.repeat(2_001), undefined]) {
      const response = await request(member)
        .post('/suggestions')
        .send({ text });
      expect(response.status).toBe(422);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  // Adds messages without going through the chat.
  const fill = (suggestionId: number, count: number, createdAt: string) =>
    db
      .insert(suggestionMessagesTable)
      .values(
        Array.from({ length: count }, () => [
          { suggestionId, author: 'member' as const, text: 'More', createdAt },
          {
            suggestionId,
            author: 'assistant' as const,
            text: 'And?',
            createdAt,
          },
        ]).flat(),
      )
      .run();
  const hoursAgo = (hours: number) =>
    new Date(Date.now() - hours * 3_600_000).toISOString();

  it('asks for the summary at the last message of a chat', async () => {
    const { id } = await start();
    await fill(id, 18, hoursAgo(30));
    // The 20th: an answer without a summary will not do.
    const { body } = await say(id, 'Last');
    expect(lastRequest().text.format.schema.properties.brief.type).toBe(
      'object',
    );
    expect(body.data.problem).not.toBeNull();

    next = summary;
    const answered = await request(member).post(`/suggestions/${id}/answer`);
    expect(answered.body.data.summary).not.toBeNull();
    expect((await say(id, 'One more')).body.error.code).toBe('CHAT_LIMIT');
    const sent = await request(member).post(`/suggestions/${id}/send`);
    expect(sent.status).toBe(200);
  });

  it('limits each member to 40 messages in a day', async () => {
    const { id } = await start();
    await fill(id, 10, hoursAgo(25));
    const second = await start();
    await fill(second.id, 37, hoursAgo(2));
    expect((await say(id, 'The 40th')).status).toBe(200);

    expect((await say(id, 'The 41st')).status).toBe(429);
    const another = await request(member)
      .post('/suggestions')
      .send({ text: 'New' });
    expect(another.body.error.code).toBe('DAILY_LIMIT');
    const { status } = await request(other)
      .post('/suggestions')
      .send({ text: 'Someone else' });
    expect(status).toBe(200);
  });
});
