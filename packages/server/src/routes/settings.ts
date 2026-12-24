import { eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';

import { db } from '../db/client.js';
import { usersTable } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// What members can choose for themselves. `emailsOn` covers reminders and club
// news; invites and password resets are always sent.
const settingsSchema = z.object({ emailsOn: z.boolean() });

router.get('/', requireAuth, async (req, res) => {
  const user = await db
    .select({ optedOut: usersTable.emailReminderOptOut })
    .from(usersTable)
    .where(eq(usersTable.id, req.user!.id))
    .get();
  res.json({ data: { emailsOn: !user?.optedOut }, error: null });
});

router.patch('/', requireAuth, async (req, res) => {
  const body = settingsSchema.safeParse(req.body);
  if (!body.success) {
    res.status(422).json({
      data: null,
      error: { code: 'VALIDATION_ERROR', message: 'Choose on or off.' },
    });
    return;
  }

  await db
    .update(usersTable)
    .set({
      emailReminderOptOut: !body.data.emailsOn,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(usersTable.id, req.user!.id))
    .run();
  res.json({ data: body.data, error: null });
});

export const settingsRouter = router;
