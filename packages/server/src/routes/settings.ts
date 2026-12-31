import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { db } from '../db/client.js';
import { usersTable } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';
import { calendarFeedUrl } from '../services/calendar.js';
import { areSuggestionsOn } from '../services/suggestion-assistant.js';

const router = Router();

// What members can choose for themselves. `emailsOn` covers reminders and club
// news; invites and password resets are always sent. `dayBeforeOn` is only
// about the reminder the day before a meeting.
const settingsSchema = z.object({
  emailsOn: z.boolean().optional(),
  dayBeforeOn: z.boolean().optional(),
  language: z.enum(['en', 'fr']).optional(),
});

const getSettings = async (userId: number) => {
  const user = await db
    .select({
      optedOut: usersTable.emailReminderOptOut,
      dayBeforeOptedOut: usersTable.dayBeforeReminderOptOut,
      language: usersTable.language,
    })
    .from(usersTable)
    .where(eq(usersTable.id, userId))
    .get();
  return {
    emailsOn: !user?.optedOut,
    dayBeforeOn: !user?.dayBeforeOptedOut,
    language: user?.language ?? 'en',
    calendarUrl: calendarFeedUrl(userId),
    suggestionsOn: areSuggestionsOn(),
  };
};

router.get('/', requireAuth, async (req, res) => {
  res.json({ data: await getSettings(req.user!.id), error: null });
});

router.patch('/', requireAuth, async (req, res) => {
  const body = settingsSchema.safeParse(req.body);
  if (!body.success) {
    res.status(422).json({
      data: null,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Choose one of the options.',
      },
    });
    return;
  }

  const { emailsOn, dayBeforeOn, language } = body.data;
  await db
    .update(usersTable)
    .set({
      emailReminderOptOut: emailsOn === undefined ? undefined : !emailsOn,
      dayBeforeReminderOptOut:
        dayBeforeOn === undefined ? undefined : !dayBeforeOn,
      language,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(usersTable.id, req.user!.id))
    .run();
  res.json({ data: await getSettings(req.user!.id), error: null });
});

export const settingsRouter = router;
