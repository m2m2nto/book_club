import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createApp } from '../app.js';
import { db } from '../db/client.js';
import { suggestionsTable, usersTable } from '../db/schema.js';
import { resetDatabase } from '../db/test-cleanup.js';
import { env } from '../env.js';
import * as emailService from './email.js';

const title = (name: string) => ({ en: name, fr: `${name} (fr)` });

describe('approved suggestions in the daily job', () => {
  const settings = { ...env };
  const sendEmail = vi.spyOn(emailService, 'sendEmail');
  let issues: Record<string, { state: string; state_reason: string | null }>;
  const fetchMock = vi.fn(async (url: string) => {
    const issue = issues[url.split('/').at(-1)!];
    return issue ? Response.json(issue) : Response.json({}, { status: 404 });
  });

  beforeEach(async () => {
    await resetDatabase();
    Object.assign(env, {
      cronSecret: 'a-long-test-secret',
      openaiApiKey: 'key',
      githubToken: 'token',
      githubRepository: 'club/app',
    });
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sendEmail.mockReset().mockResolvedValue({ refused: 0 } as never);
    const [member] = await db
      .insert(usersTable)
      .values([{ email: 'marta@example.com', name: 'Marta', language: 'fr' }])
      .returning()
      .all();
    const suggest = (
      status: typeof suggestionsTable.$inferInsert.status,
      issueNumber: number | null,
    ) => ({
      userId: member!.id,
      status,
      issueNumber,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      brief: {
        type: 'idea' as const,
        title: title(`Issue ${issueNumber}`),
        summary: title('Summary'),
        memberSummary: { wanted: 'a', why: 'b', worksWhen: 'c' },
        today: 'a',
        wanted: 'b',
        why: 'c',
        acceptanceCriteria: ['d'],
        outOfScope: [],
        openQuestions: [],
        steps: null,
      },
    });
    await db
      .insert(suggestionsTable)
      .values([
        // First, so that its failure comes before the others.
        suggest('approved', 404),
        suggest('approved', 1),
        suggest('approved', 2),
        suggest('approved', 3),
        suggest('sent', null),
        suggest('live', 5),
      ])
      .run();
    issues = {
      1: { state: 'open', state_reason: null },
      2: { state: 'closed', state_reason: 'completed' },
      3: { state: 'closed', state_reason: 'not_planned' },
    };
  });

  afterEach(() => {
    Object.assign(env, settings);
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const runJob = async () => {
    const { status } = await request(createApp())
      .get('/api/cron/keep-alive')
      .set('Authorization', 'Bearer a-long-test-secret');
    expect(status).toBe(200);
  };
  const statuses = async () =>
    Object.fromEntries(
      (await db.select().from(suggestionsTable).all()).map(
        ({ issueNumber, status }) => [issueNumber, status],
      ),
    );

  it('become live or declined with their issue, and tell the member once', async () => {
    await runJob();
    expect(await statuses()).toEqual({
      404: 'approved',
      1: 'approved',
      2: 'live',
      3: 'declined',
      null: 'sent',
      5: 'live',
    });
    const emails = sendEmail.mock.calls.map(([email]) => email);
    expect(emails).toMatchObject([
      {
        bcc: ['marta@example.com'],
        subject: 'Ta suggestion est en ligne : Issue 2 (fr)',
      },
      { subject: 'Ta suggestion n’est pas retenue : Issue 3 (fr)' },
    ]);
    expect(emails[1]!.text).toContain('Nous avons décidé de ne pas');

    await runJob();
    expect(sendEmail).toHaveBeenCalledTimes(2);
  });

  it('are left alone when suggestions are off', async () => {
    env.githubToken = undefined;
    await runJob();
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await statuses())[2]).toBe('approved');
  });
});
