import { and, eq, notInArray } from 'drizzle-orm';

import type { ClubMessage } from '../../../shared/src/messages.js';
import type { Language } from '../../../shared/src/types.js';
import { db } from '../db/client.js';
import { usersTable } from '../db/schema.js';
import { sendEmail, withOptOutNote } from './email.js';

const languages: Language[] = ['en', 'fr'];

// Emails every active member who has not opted out, or is listed in `except`,
// in one message per language with hidden recipients. Returns how many, or null
// if any message failed: what it is about is already saved, so a failure must
// not look like a failed save.
export const notifyMembers = async (
  message: (language: Language) => ClubMessage,
  {
    calendar,
    except = [],
  }: { calendar?: (language: Language) => string; except?: number[] } = {},
) => {
  try {
    const members = await db
      .select({ email: usersTable.email, language: usersTable.language })
      .from(usersTable)
      .where(
        and(
          eq(usersTable.active, true),
          eq(usersTable.emailReminderOptOut, false),
          notInArray(usersTable.id, except),
        ),
      )
      .all();
    // Settled, not all: one failure must not cut the other message short.
    const results = await Promise.allSettled(
      languages.map(async (language) => {
        const bcc = members
          .filter((member) => (member.language ?? 'en') === language)
          .map((member) => member.email);
        if (!bcc.length) return;
        const { subject, text } = message(language);
        await sendEmail({
          bcc,
          subject,
          text: withOptOutNote(text, language),
          calendar: calendar?.(language),
        });
      }),
    );
    const failures = results.filter((result) => result.status === 'rejected');
    for (const { reason } of failures) {
      console.error('[notifications] Failed to email members', reason);
    }
    return failures.length ? null : members.length;
  } catch (error) {
    console.error('[notifications] Failed to email members', error);
    return null;
  }
};
