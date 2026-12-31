import crypto from 'node:crypto';

import { Router } from 'express';

import { deleteExpiredSessions } from '../auth/session-store.js';
import { env } from '../env.js';
import { runReminderJob } from '../services/reminders.js';
import { updateApprovedSuggestions } from '../services/suggestion-job.js';

const router = Router();

const isAuthorized = (header: string | undefined) => {
  if (!env.cronSecret || !header) return false;

  const expected = Buffer.from(`Bearer ${env.cronSecret}`);
  const actual = Buffer.from(header);
  return (
    actual.length === expected.length &&
    crypto.timingSafeEqual(actual, expected)
  );
};

// Turso's free plan archives a database after 10 days without use, so Vercel
// calls this once a day. See vercel.json. It also sends the meeting reminders
// and checks on approved suggestions, because the timer in index.ts does not run
// on Vercel.
router.get('/keep-alive', async (req, res) => {
  if (!isAuthorized(req.get('authorization'))) {
    res.status(401).json({
      data: null,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
    });
    return;
  }

  await deleteExpiredSessions();
  await runReminderJob();
  await updateApprovedSuggestions();
  res.json({ data: { success: true }, error: null });
});

export const cronRouter = router;
