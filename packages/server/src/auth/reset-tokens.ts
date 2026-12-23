import crypto from 'node:crypto';

import { and, eq, exists, gt, isNull } from 'drizzle-orm';

import { db } from '../db/client.js';
import { env } from '../env.js';
import { authTokensTable, usersTable } from '../db/schema.js';

const TOKEN_BYTES = 32;
const DAY_MS = 1000 * 60 * 60 * 24;
// People may not act on an invite sent over chat the same day.
const TOKEN_TTL_MS = { invite: 7 * DAY_MS, 'password-reset': DAY_MS };

const hashRawToken = (rawToken: string) => {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
};

export const createAuthToken = async ({
  userId,
  type,
  createdByUserId,
}: {
  userId: number;
  type: 'invite' | 'password-reset';
  createdByUserId?: number;
}) => {
  const rawToken = crypto.randomBytes(TOKEN_BYTES).toString('hex');
  const tokenHash = hashRawToken(rawToken);
  const expiresAt = new Date(Date.now() + TOKEN_TTL_MS[type]).toISOString();

  await db.batch([
    db
      .delete(authTokensTable)
      .where(
        and(
          eq(authTokensTable.userId, userId),
          eq(authTokensTable.type, type),
          isNull(authTokensTable.consumedAt),
        ),
      ),
    db.insert(authTokensTable).values({
      userId,
      type,
      tokenHash,
      expiresAt,
      createdByUserId,
    }),
  ]);

  return {
    rawToken,
    expiresAt,
  };
};

export const getActiveAuthToken = async ({
  rawToken,
  type,
}: {
  rawToken: string;
  type: 'invite' | 'password-reset';
}) => {
  const tokenHash = hashRawToken(rawToken);
  const now = new Date().toISOString();

  return await db
    .select({
      id: authTokensTable.id,
      userId: authTokensTable.userId,
      type: authTokensTable.type,
      expiresAt: authTokensTable.expiresAt,
      consumedAt: authTokensTable.consumedAt,
      userEmail: usersTable.email,
      userName: usersTable.name,
      userActive: usersTable.active,
      userDeletedAt: usersTable.deletedAt,
    })
    .from(authTokensTable)
    .innerJoin(usersTable, eq(usersTable.id, authTokensTable.userId))
    .where(
      and(
        eq(authTokensTable.tokenHash, tokenHash),
        eq(authTokensTable.type, type),
        isNull(authTokensTable.consumedAt),
        gt(authTokensTable.expiresAt, now),
      ),
    )
    .get();
};

// Sets the password and uses up the link in one step. Returns false if the
// link was already used, including by a request running at the same moment.
export const setPasswordWithToken = async ({
  tokenId,
  userId,
  passwordHash,
}: {
  tokenId: number;
  userId: number;
  passwordHash: string;
}) => {
  const now = new Date().toISOString();
  const unusedToken = db
    .select({ id: authTokensTable.id })
    .from(authTokensTable)
    .where(
      and(eq(authTokensTable.id, tokenId), isNull(authTokensTable.consumedAt)),
    );

  const [, consumed] = await db.batch([
    db
      .update(usersTable)
      .set({ passwordHash, passwordSetAt: now })
      .where(and(eq(usersTable.id, userId), exists(unusedToken))),
    db
      .update(authTokensTable)
      .set({ consumedAt: now })
      .where(
        and(
          eq(authTokensTable.id, tokenId),
          isNull(authTokensTable.consumedAt),
        ),
      )
      .returning({ id: authTokensTable.id }),
    // Any other open link for this user stops working too.
    db
      .delete(authTokensTable)
      .where(
        and(
          eq(authTokensTable.userId, userId),
          isNull(authTokensTable.consumedAt),
        ),
      ),
  ]);

  return consumed.length > 0;
};

export const buildResetPasswordUrl = (rawToken: string) => {
  return `${env.clientUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
};
