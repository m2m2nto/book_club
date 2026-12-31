import { and, eq, isNotNull } from 'drizzle-orm';

import {
  suggestionDeclined,
  suggestionLive,
} from '../../../shared/src/messages.js';
import { db } from '../db/client.js';
import { suggestionsTable } from '../db/schema.js';
import { env } from '../env.js';
import { notifyMembers } from './notifications.js';
import { areSuggestionsOn } from './suggestion-assistant.js';
import { getIssueOutcome } from './suggestion-issues.js';

// Once a day, looks at the issues of approved suggestions: merging the pull
// request closes the issue as completed, which means the change is live.
export const updateApprovedSuggestions = async () => {
  if (!areSuggestionsOn()) return;

  const approved = await db
    .select()
    .from(suggestionsTable)
    .where(
      and(
        eq(suggestionsTable.status, 'approved'),
        isNotNull(suggestionsTable.issueNumber),
      ),
    )
    .all();
  for (const { id, userId, issueNumber, brief } of approved) {
    // One that fails is tried again tomorrow, and must not stop the rest.
    try {
      const outcome = await getIssueOutcome(issueNumber!);
      if (outcome === 'open') continue;
      const isLive = outcome === 'completed';
      const now = new Date().toISOString();
      const updated = await db
        .update(suggestionsTable)
        .set({
          status: isLive ? 'live' : 'declined',
          liveAt: isLive ? now : null,
          updatedAt: now,
        })
        .where(
          and(
            eq(suggestionsTable.id, id),
            eq(suggestionsTable.status, 'approved'),
          ),
        )
        .run();
      if (!updated.rowsAffected) continue;
      await notifyMembers(
        (language) => {
          const info = { id, title: brief?.title[language] ?? '' };
          return isLive
            ? suggestionLive(info, env.clientUrl, language)
            : suggestionDeclined(
                { ...info, reason: null },
                env.clientUrl,
                language,
              );
        },
        { only: [userId] },
      );
    } catch (error) {
      console.error(
        `[suggestions] Could not check issue ${issueNumber}`,
        error instanceof Error ? error.message : error,
      );
    }
  }
};
