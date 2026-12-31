import { eq } from 'drizzle-orm';
import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SuggestionBrief } from '../../../shared/src/types.js';
import { db } from '../db/client.js';
import { suggestionsTable, usersTable } from '../db/schema.js';
import { resetDatabase } from '../db/test-cleanup.js';
import { env } from '../env.js';
import * as emailService from '../services/email.js';
import { adminSuggestionsRouter } from './admin-suggestions.js';
import { dashboardRouter } from './dashboard.js';
import { suggestionsRouter } from './suggestions.js';

const createApp = (user?: Express.User) => {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.assign(req, { isAuthenticated: () => Boolean(user), user });
    next();
  });
  app.use('/review', adminSuggestionsRouter);
  app.use('/suggestions', suggestionsRouter);
  app.use('/dashboard', dashboardRouter);
  return app;
};

const brief: SuggestionBrief = {
  type: 'idea',
  title: { en: 'Bring guests', fr: 'Venir avec des invités' },
  summary: { en: 'Say how many guests.', fr: 'Indique tes invités.' },
  memberSummary: { wanted: 'Guests', why: 'Chairs', worksWhen: 'Seen' },
  today: 'Members answer for themselves.',
  wanted: 'Guests can be counted.',
  why: 'Chairs.',
  acceptanceCriteria: ['The meeting page shows guests.', 'It can be undone.'],
  outOfScope: [],
  openQuestions: ['Is there a maximum?'],
  steps: null,
};
const publicText = {
  title: brief.title,
  summary: { en: 'Count your guests.', fr: brief.summary.fr },
  text: '## Wanted\nGuests, edited',
};

type Issue = {
  number: number;
  title: string;
  body: string;
  labels: Array<{ name: string }>;
  user: { login: string };
  pull_request?: object;
};

describe('reviewing suggestions', () => {
  let member: ReturnType<typeof createApp>;
  let admin: ReturnType<typeof createApp>;
  let id: number;
  // A small GitHub.
  let issues: Issue[];
  let failOn: string | null;
  let dropLabels: 'never' | 'once' | 'always';
  const settings = { ...env };
  const sendEmail = vi.spyOn(emailService, 'sendEmail');
  const calls: string[] = [];

  const fakeFetch = async (url: string, init: RequestInit) => {
    if (url.startsWith('https://api.openai.com/')) {
      const text = JSON.stringify({ reply: 'Is this right?', brief });
      return Response.json({
        status: 'completed',
        output: [{ type: 'message', content: [{ type: 'output_text', text }] }],
      });
    }
    const call = `${init.method} ${url.replace('https://api.github.com/repos/club/app', '')}`;
    calls.push(call);
    if (failOn && call.startsWith(failOn)) {
      return Response.json({ message: 'Bad credentials' }, { status: 401 });
    }
    if (init.method === 'GET') return Response.json(issues);
    const { labels = [], ...body } = JSON.parse(init.body as string);
    const named = labels.map((name: string) => ({ name }));
    if (call.endsWith('/labels')) {
      if (dropLabels === 'always') return Response.json([]);
      issues.at(-1)!.labels = named;
      return Response.json(named);
    }
    const kept = dropLabels === 'never' ? named : [];
    if (init.method === 'PATCH') {
      const issue = issues.find(({ number }) => url.endsWith(`/${number}`))!;
      return Response.json(Object.assign(issue, body, { labels: kept }));
    }
    const issue = {
      number: issues.length + 12,
      user: { login: 'Club' },
      ...body,
      labels: kept,
    };
    issues.push(issue);
    return Response.json(issue);
  };

  const post = (app: typeof admin, path: string, body: object = {}) =>
    request(app).post(path).send(body);
  const approve = (body: object = {}) =>
    post(admin, `/review/${id}/approve`, { ...publicText, ...body });
  const status = async () =>
    (await db.select().from(suggestionsTable).all())[0]!.status;
  const emails = () =>
    sendEmail.mock.calls.map(
      ([email]) =>
        email as unknown as {
          bcc: string[];
          subject: string;
          text: string;
        },
    );

  beforeEach(async () => {
    await resetDatabase();
    Object.assign(env, {
      openaiApiKey: 'key',
      githubToken: 'token',
      githubRepository: 'club/app',
    });
    issues = [];
    failOn = null;
    dropLabels = 'never';
    calls.length = 0;
    vi.stubGlobal('fetch', vi.fn(fakeFetch));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sendEmail.mockReset().mockResolvedValue({ refused: 0 } as never);
    const users = await db
      .insert(usersTable)
      .values([
        { email: 'marta@example.com', name: 'Marta Surname', language: 'fr' },
        { email: 'admin@example.com', name: 'Admin', role: 'admin' },
      ])
      .returning()
      .all();
    [member, admin] = users.map((user) => createApp(user)) as [
      typeof member,
      typeof admin,
    ];
    const draft = await post(member, '/suggestions', { text: 'I want guests' });
    id = draft.body.data.id;
  });

  afterEach(() => {
    Object.assign(env, settings);
    vi.unstubAllGlobals();
  });

  const send = () => post(member, `/suggestions/${id}/send`);

  it('is only for organizers, and only when set up', async () => {
    await send();
    const answers = await Promise.all(
      [member, createApp()].flatMap((app) => [
        request(app).get('/review'),
        request(app).get(`/review/${id}`),
        post(app, `/review/${id}/question`, { text: 'Why?' }),
        post(app, `/review/${id}/decline`, { reason: 'No' }),
        post(app, `/review/${id}/approve`, publicText),
      ]),
    );
    expect(answers.map((answer) => answer.status)).toEqual([
      ...Array(5).fill(403),
      ...Array(5).fill(401),
    ]);
    env.githubToken = undefined;
    expect((await request(admin).get('/review')).status).toBe(404);
    expect(await status()).toBe('sent');
  });

  it('never shows a draft', async () => {
    expect((await request(admin).get('/review')).body.data).toEqual([]);
    const answers = await Promise.all([
      request(admin).get(`/review/${id}`),
      post(admin, `/review/${id}/question`, { text: 'Why?' }),
      post(admin, `/review/${id}/decline`, { reason: 'No' }),
      approve(),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual(Array(4).fill(404));
  });

  it('shows what was sent and by whom, and emails organizers', async () => {
    await send();
    expect(emails()).toMatchObject([
      { bcc: ['admin@example.com'], subject: 'New suggestion: Bring guests' },
    ]);
    expect(emails()[0]!.text).toContain(`/manage/suggestions/${id}`);

    const list = (await request(admin).get('/review')).body.data;
    expect(list).toMatchObject([
      { id, status: 'sent', author: 'Marta Surname' },
    ]);
    const { data } = (await request(admin).get(`/review/${id}`)).body;
    expect(data).toMatchObject({ title: brief.title, issueUrl: null });
    expect(data.messages).toHaveLength(2);
    expect(data.text).toBe(
      [
        '## Type\nIdea',
        '## Today\nMembers answer for themselves.',
        '## Wanted\nGuests can be counted.',
        '## Why\nChairs.',
        '## Done when\n- The meeting page shows guests.\n- It can be undone.',
        '## Open questions\n- Is there a maximum?',
      ].join('\n\n'),
    );
  });

  it('asks a question, which the member answers and sends again', async () => {
    await send();
    sendEmail.mockClear();
    const home = async () =>
      (await request(member).get('/dashboard')).body.data.suggestionQuestions;
    expect(await home()).toEqual([]);

    const asked = await post(admin, `/review/${id}/question`, {
      text: 'How many?',
    });
    expect(asked.body.data).toMatchObject({ status: 'question' });
    expect(emails()).toMatchObject([
      {
        bcc: ['marta@example.com'],
        subject: 'Une question sur ta suggestion : Venir avec des invités',
      },
    ]);
    expect(emails()[0]!.text).toContain('How many?');
    expect(await home()).toMatchObject([{ id, title: brief.title }]);
    expect(
      (await request(admin).get('/dashboard')).body.data.suggestionQuestions,
    ).toEqual([]);
    const { own } = (await request(member).get('/suggestions')).body.data;
    expect(own[0].question).toBe('How many?');

    // Not before answering, and nobody can approve it meanwhile.
    expect((await send()).status).toBe(409);
    expect((await approve()).status).toBe(409);
    const again = await post(admin, `/review/${id}/question`, { text: 'Hm?' });
    expect(again.status).toBe(409);
    const removed = await request(member).delete(`/suggestions/${id}`);
    expect(removed.status).toBe(409);

    await post(member, `/suggestions/${id}/messages`, { text: 'Two' });
    const input = JSON.parse(
      vi.mocked(fetch).mock.lastCall![1]!.body as string,
    ).input;
    expect(JSON.stringify(input)).toContain('[An organizer asks] How many?');
    sendEmail.mockClear();
    expect((await send()).body.data.status).toBe('sent');
    expect(emails()[0]!.subject).toBe('Question answered: Bring guests');
    expect(await home()).toEqual([]);
  });

  it('declines with a reason that only the member sees', async () => {
    await send();
    sendEmail.mockClear();
    const path = `/review/${id}/decline`;
    expect((await post(admin, path, { reason: ' ' })).status).toBe(422);
    await post(admin, path, { reason: 'It exists already.' });
    expect((await post(admin, path, { reason: 'Again' })).status).toBe(409);
    expect((await approve()).status).toBe(409);

    expect(emails()).toHaveLength(1);
    expect(emails()[0]).toMatchObject({ bcc: ['marta@example.com'] });
    expect(emails()[0]!.text).toContain('It exists already.');
    const mine = (await request(member).get(`/suggestions/${id}`)).body.data;
    expect(mine).toMatchObject({
      status: 'declined',
      declineReason: 'It exists already.',
    });
    const { club } = (await request(admin).get('/suggestions')).body.data;
    expect(club).toEqual([]);
    expect(calls).toEqual([]);
  });

  it('publishes the approved text and nothing about the member', async () => {
    await send();
    sendEmail.mockClear();
    const { data } = (await approve()).body;
    expect(data).toMatchObject({
      status: 'approved',
      text: publicText.text,
      summary: publicText.summary,
      issueNumber: 12,
      issueUrl: 'https://github.com/club/app/issues/12',
    });
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({
      title: 'Bring guests',
      labels: [{ name: 'suggestion' }],
    });
    expect(issues[0]!.body).toMatch(
      /^Count your guests\.\n\n## Wanted\nGuests, edited\n\n<!-- suggestion \d+ \S+ -->$/,
    );
    expect(JSON.stringify(issues)).not.toMatch(/Marta|marta@|I want guests/);
    expect(emails()).toMatchObject([
      {
        bcc: ['marta@example.com'],
        subject: 'Ta suggestion est acceptée : Venir avec des invités',
      },
    ]);
    const { club } = (await request(admin).get('/suggestions')).body.data;
    expect(club).toMatchObject([{ summary: publicText.summary }]);

    expect((await approve()).status).toBe(409);
    const declined = await post(admin, `/review/${id}/decline`, {
      reason: 'No',
    });
    expect(declined.status).toBe(409);
    expect(issues).toHaveLength(1);
  });

  it('makes one issue when approved twice at once', async () => {
    await send();
    const answers = await Promise.all([approve(), approve()]);
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 409]);
    expect(issues).toHaveLength(1);
  });

  it.each([
    ['the start', 'GET', 0],
    ['the issue', 'POST /issues', 0],
  ])('stays sent when GitHub fails at %s', async (_name, call, made) => {
    await send();
    failOn = call;
    expect((await approve()).body.error.code).toBe('GITHUB_FAILED');
    expect(await status()).toBe('sent');
    expect(issues).toHaveLength(made);

    failOn = null;
    expect((await approve()).status).toBe(200);
    expect(issues).toHaveLength(1);
  });

  it('uses the same issue again when only the label failed', async () => {
    await send();
    dropLabels = 'always';
    expect((await approve()).body.error.code).toBe('GITHUB_FAILED');
    expect(await status()).toBe('sent');

    dropLabels = 'once';
    const { data } = (await approve({ text: 'Newer text' })).body;
    expect(data.issueNumber).toBe(12);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.body).toContain('Newer text');
    expect(issues[0]!.labels).toEqual([{ name: 'suggestion' }]);
  });

  it('is not fooled by a stranger’s issue with the same marker', async () => {
    await send();
    const { createdAt } = (await db.select().from(suggestionsTable).get())!;
    issues.push({
      number: 3,
      title: 'Mine',
      body: `<!-- suggestion ${id} ${createdAt} -->`,
      labels: [{ name: 'suggestion' }],
      user: { login: 'stranger' },
    });
    expect((await approve()).body.data.issueNumber).toBe(13);
    expect(issues[0]!.title).toBe('Mine');
  });

  it('warns before publishing a name or an address', async () => {
    await send();
    for (const [text, found] of [
      ['Marta’s sister', 'Marta'],
      ["Marta's sister", 'Marta'],
      ['Ask SURNAME or Surname.', 'Surname'],
      ['Write to someone@else.org', 'someone@else.org'],
    ]) {
      const { error } = (await approve({ text })).body;
      expect(error).toEqual({
        code: 'NAMES_FOUND',
        message: `This text may name someone: ${found}.`,
      });
    }
    expect(calls).toEqual([]);
    // Part of a longer word is not a name.
    expect((await approve({ text: 'Martaban' })).status).toBe(200);
  });

  it('can publish a name after the warning, without calling anyone', async () => {
    await send();
    const text = 'Thanks @octocat, says Marta <!-- hidden -->';
    expect((await approve({ text, allowNames: true })).status).toBe(200);
    expect(issues[0]!.body).not.toContain('@octocat');
    expect(issues[0]!.body).not.toContain('<!-- hidden');
  });

  it('refuses incomplete text', async () => {
    await send();
    for (const body of [
      { text: ' ' },
      { title: { en: 'Only English', fr: '' } },
      { summary: undefined },
    ]) {
      expect((await approve(body)).status).toBe(422);
    }
  });

  it('saves the decision even when the email fails', async () => {
    await send();
    sendEmail.mockRejectedValue(new Error('SMTP down'));
    expect((await approve()).status).toBe(200);
    expect(await status()).toBe('approved');
  });

  it('can be approved again two minutes after an attempt that died', async () => {
    await send();
    const claim = (seconds: number) =>
      db
        .update(suggestionsTable)
        .set({ decidedAt: new Date(Date.now() - seconds * 1000).toISOString() })
        .where(eq(suggestionsTable.id, id))
        .run();
    await claim(60);
    expect((await approve()).status).toBe(409);
    await claim(121);
    expect((await approve()).status).toBe(200);
  });
});
