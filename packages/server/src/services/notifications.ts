import { and, eq, notInArray } from 'drizzle-orm';

import type { ClubMessage } from '../../../shared/src/messages.js';
import { db } from '../db/client.js';
import { usersTable } from '../db/schema.js';
import { sendEmail, withOptOutNote } from './email.js';

// Emails every active member who has not opted out, or is listed in `except`, in one message with hidden
// recipients. Returns how many, or null if it failed: what the message is about
// is already saved, so a failure must not look like a failed save.
export const notifyMembers = async (
  { subject, text }: ClubMessage,
  { calendar, except = [] }: { calendar?: string; except?: number[] } = {},
) => {
  try {
    const members = await db
      .select({ email: usersTable.email })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.active, true),
          eq(usersTable.emailReminderOptOut, false),
          notInArray(usersTable.id, except),
        ),
      )
      .all();
    if (members.length) {
      await sendEmail({
        bcc: members.map((member) => member.email),
        subject,
        text: withOptOutNote(text),
        calendar,
      });
    }
    return members.length;
  } catch (error) {
    console.error('[notifications] Failed to email members', error);
    return null;
  }
};
