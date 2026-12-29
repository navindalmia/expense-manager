/**
 * Login lockout policy.
 *
 * Single home for the "N wrong passwords => locked for M minutes" rules so the
 * controller only asks questions ("how long is left?") and records outcomes.
 *
 * Rules:
 *  - Counting, expiry reset and the lock decision are ONE SQL statement, so the
 *    threshold decision is atomic with the increment (Postgres row lock serialises
 *    concurrent failures; no read-modify-write, no window where count>=threshold
 *    but the lock is unwritten).
 *  - A lock that has expired starts a fresh window: the counter restarts at 1 for
 *    the next failure, so one typo after the lock does not re-lock.
 *  - Attempts made while locked are rejected before the password check and are
 *    never counted, so they cannot extend the lock.
 */

import prisma from '../lib/prisma';
import { AppError } from '../errors/AppError';

export const ACCOUNT_LOCKOUT_THRESHOLD = 5;
export const ACCOUNT_LOCKOUT_DURATION_MINUTES = 15;

const MS_PER_MINUTE = 60 * 1000;

interface FailedLoginResult {
  failedAttempts: number;
  locked: boolean;
}

interface FailedLoginRow {
  failedLoginAttempts: number;
  lockedUntil: Date | null;
}

/**
 * Whole minutes (rounded up, minimum 1) until the lock ends, or 0 when the
 * account is not currently locked.
 */
export function getLockRemainingMinutes(lockedUntil: Date | null, now: Date = new Date()): number {
  if (!lockedUntil || lockedUntil.getTime() <= now.getTime()) return 0;
  return Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / MS_PER_MINUTE));
}

/**
 * Records one failed password attempt and locks the account when the threshold is reached.
 *
 * Single atomic UPDATE ... RETURNING:
 *  - lock still active (concurrent request already locked it): nothing changes, so a
 *    burst can neither extend the lock nor inflate the counter;
 *  - lock expired: the window restarts, this failure is attempt 1;
 *  - otherwise: counter + 1, and lockedUntil is set in the same statement when the new
 *    count reaches the threshold.
 * Callers must still reject an already-locked account before comparing the password.
 */
export async function recordFailedLogin(userId: number, now: Date = new Date()): Promise<FailedLoginResult> {
  const lockUntil = new Date(now.getTime() + ACCOUNT_LOCKOUT_DURATION_MINUTES * MS_PER_MINUTE);

  const rows = await prisma.$queryRaw<FailedLoginRow[]>`
    UPDATE "User" SET
      "failedLoginAttempts" = CASE
        WHEN "lockedUntil" IS NOT NULL AND "lockedUntil" > ${now} THEN "failedLoginAttempts"
        WHEN "lockedUntil" IS NOT NULL THEN 1
        ELSE "failedLoginAttempts" + 1
      END,
      "lockedUntil" = CASE
        WHEN "lockedUntil" IS NOT NULL AND "lockedUntil" > ${now} THEN "lockedUntil"
        WHEN (CASE WHEN "lockedUntil" IS NOT NULL THEN 1 ELSE "failedLoginAttempts" + 1 END) >= ${ACCOUNT_LOCKOUT_THRESHOLD}
          THEN ${lockUntil}
        ELSE NULL
      END
    WHERE "id" = ${userId}
    RETURNING "failedLoginAttempts", "lockedUntil"`;

  const row = rows[0];
  if (!row) {
    // User vanished between the credential check and the failure write: fail closed.
    throw new AppError('USER.NOT_FOUND', 404, 'USER_NOT_FOUND');
  }

  return {
    failedAttempts: row.failedLoginAttempts,
    locked: getLockRemainingMinutes(row.lockedUntil, now) > 0,
  };
}
