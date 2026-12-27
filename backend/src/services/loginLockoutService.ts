/**
 * Login lockout policy.
 *
 * Single home for the "N wrong passwords => locked for M minutes" rules so the
 * controller only asks questions ("how long is left?") and records outcomes.
 *
 * Rules:
 *  - Failed attempts are counted with an atomic DB increment (no read-modify-write).
 *  - A lock that has expired starts a fresh window: the counter is reset before
 *    the next failure is counted, so one typo after the lock does not re-lock.
 *  - Attempts made while locked are rejected before the password check and are
 *    never counted, so they cannot extend the lock.
 */

import prisma from '../lib/prisma';

export const ACCOUNT_LOCKOUT_THRESHOLD = 5;
export const ACCOUNT_LOCKOUT_DURATION_MINUTES = 15;

const MS_PER_MINUTE = 60 * 1000;

export interface FailedLoginResult {
  failedAttempts: number;
  locked: boolean;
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
 * Only call for an account that is not currently locked.
 */
export async function recordFailedLogin(userId: number, now: Date = new Date()): Promise<FailedLoginResult> {
  // Conditional + idempotent: only matches a lock that has already expired, so
  // concurrent requests cannot reset a fresh in-progress window.
  await prisma.user.updateMany({
    where: { id: userId, lockedUntil: { lte: now } },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  });

  const { failedLoginAttempts } = await prisma.user.update({
    where: { id: userId },
    data: { failedLoginAttempts: { increment: 1 } },
    select: { failedLoginAttempts: true },
  });

  const locked = failedLoginAttempts >= ACCOUNT_LOCKOUT_THRESHOLD;
  if (locked) {
    await prisma.user.update({
      where: { id: userId },
      data: { lockedUntil: new Date(now.getTime() + ACCOUNT_LOCKOUT_DURATION_MINUTES * MS_PER_MINUTE) },
    });
  }

  return { failedAttempts: failedLoginAttempts, locked };
}
