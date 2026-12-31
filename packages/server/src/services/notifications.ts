import { and, eq, inArray, notInArray } from 'drizzle-orm';

import type { ClubMessage } from '../../../shared/src/messages.js';
import type { Language } from '../../../shared/src/types.js';
import { db } from '../db/client.js';
import { usersTable } from '../db/schema.js';
import { sendEmail, withOptOutNote } from './email.js';

const languages: Language[] = ['en', 'fr'];

// Emails every active member who has not opted out, is not in `except` and, if
// `only` is given, is in it. Sends one message per language with hidden
// recipients. Returns how many the mail server accepted, or null if any message
// failed: what it is about is already saved, so a failure must not look like a
// failed save.
export const notifyMembers = async (
  message: (language: Language) => ClubMessage,
  {
    calendar,
    except = [],
    only,
    adminsOnly = false,
  }: {
    calendar?: (language: Language) => string;
    except?: number[];
    only?: number[];
    adminsOnly?: boolean;
  } = {},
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
          only ? inArray(usersTable.id, only) : undefined,
          adminsOnly ? eq(usersTable.role, 'admin') : undefined,
        ),
      )
      .all();
    // Settled, not all: one failure must not cut the other message short.
    const results = await Promise.allSettled(
      languages.map(async (language) => {
        const bcc = members
          .filter((member) => (member.language ?? 'en') === language)
          .map((member) => member.email);
        if (!bcc.length) return 0;
        const { subject, text } = message(language);
        const { refused } = await sendEmail({
          bcc,
          subject,
          text: withOptOutNote(text, language),
          calendar: calendar?.(language),
        });
        if (refused) {
          console.error(`[notifications] ${refused} address(es) refused`);
        }
        return bcc.length - refused;
      }),
    );
    let emailed = 0;
    let failed = false;
    for (const result of results) {
      if (result.status === 'fulfilled') {
        emailed += result.value;
      } else {
        failed = true;
        console.error('[notifications] Failed to email members', result.reason);
      }
    }
    return failed ? null : emailed;
  } catch (error) {
    console.error('[notifications] Failed to email members', error);
    return null;
  }
};
