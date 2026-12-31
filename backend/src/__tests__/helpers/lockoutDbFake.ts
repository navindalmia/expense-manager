/**
 * Test double for the atomic failed-login statement in services/loginLockoutService.ts.
 *
 * The service issues ONE `UPDATE "User" ... RETURNING` through prisma.$queryRaw. A mock cannot
 * run SQL, so this fake re-implements the statement's documented semantics over a single
 * in-memory row, executed synchronously (like Postgres' row lock serialising concurrent
 * UPDATEs). It proves the service/controller contract and the policy; it does NOT prove the
 * SQL text itself (that needs a real Postgres, see the integration test).
 */
import prisma from '../../lib/prisma';
import { ACCOUNT_LOCKOUT_THRESHOLD } from '../../services/loginLockoutService';

export interface LockoutRow {
  failedLoginAttempts: number;
  lockedUntil: Date | null;
}

/** Applies the UPDATE semantics to `row` and returns the RETURNING row. */
export function applyFailedLoginStatement(row: LockoutRow, now: Date, lockUntil: Date): LockoutRow {
  const active = row.lockedUntil !== null && row.lockedUntil.getTime() > now.getTime();
  if (!active) {
    const next = row.lockedUntil !== null ? 1 : row.failedLoginAttempts + 1;
    row.failedLoginAttempts = next;
    row.lockedUntil = next >= ACCOUNT_LOCKOUT_THRESHOLD ? lockUntil : null;
  }
  return { ...row };
}

/**
 * Routes prisma.$queryRaw to the fake. Tagged-template call shape:
 * (strings, now, ..., lockUntil, userId) -> values are [now, now, now, now, threshold, lockUntil, id].
 */
export function installLockoutDbFake(row: LockoutRow): jest.Mock {
  const fn = prisma.$queryRaw as unknown as jest.Mock;
  fn.mockImplementation(async (_strings: TemplateStringsArray, ...values: unknown[]) => {
    const dates = values.filter((v): v is Date => v instanceof Date);
    const now = dates[0] as Date;
    const lockUntil = dates[dates.length - 1] as Date;
    return [applyFailedLoginStatement(row, now, lockUntil)];
  });
  return fn;
}
