import { and, eq, gte, lt } from 'drizzle-orm';
import session from 'express-session';

import { db } from '../db/client.js';
import { sessionsTable } from '../db/schema.js';

export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

const getExpiry = (sessionData: session.SessionData) =>
  sessionData.cookie.expires
    ? new Date(sessionData.cookie.expires).getTime()
    : Date.now() + SESSION_TTL_MS;

export const deleteExpiredSessions = async () => {
  await db
    .delete(sessionsTable)
    .where(lt(sessionsTable.expire, Date.now()))
    .run();
};

export class DatabaseSessionStore extends session.Store {
  override get(
    sid: string,
    callback: (err?: unknown, sessionData?: session.SessionData | null) => void,
  ) {
    db.select({ sess: sessionsTable.sess })
      .from(sessionsTable)
      .where(
        and(eq(sessionsTable.sid, sid), gte(sessionsTable.expire, Date.now())),
      )
      .get()
      .then((row) =>
        row ? (JSON.parse(row.sess) as session.SessionData) : null,
      )
      .then(
        (sessionData) => callback(undefined, sessionData),
        (error: unknown) => callback(error),
      );
  }

  override set(
    sid: string,
    sessionData: session.SessionData,
    callback?: (err?: unknown) => void,
  ) {
    const sess = JSON.stringify(sessionData);
    const expire = getExpiry(sessionData);

    db.insert(sessionsTable)
      .values({ sid, sess, expire })
      .onConflictDoUpdate({
        target: sessionsTable.sid,
        set: { sess, expire },
      })
      .run()
      .then(
        () => callback?.(),
        (error: unknown) => callback?.(error),
      );
  }

  override destroy(sid: string, callback?: (err?: unknown) => void) {
    db.delete(sessionsTable)
      .where(eq(sessionsTable.sid, sid))
      .run()
      .then(
        () => callback?.(),
        (error: unknown) => callback?.(error),
      );
  }

  override touch(
    sid: string,
    sessionData: session.SessionData,
    callback?: () => void,
  ) {
    db.update(sessionsTable)
      .set({ expire: getExpiry(sessionData) })
      .where(eq(sessionsTable.sid, sid))
      .run()
      .then(
        () => callback?.(),
        // express-session ignores touch errors; the session just expires sooner.
        () => callback?.(),
      );
  }
}
