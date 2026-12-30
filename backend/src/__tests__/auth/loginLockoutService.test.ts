/**
 * Login lockout policy (services/loginLockoutService.ts)
 */

import prisma from '../../lib/prisma';
import { installLockoutDbFake, LockoutRow } from '../helpers/lockoutDbFake';
import {
  ACCOUNT_LOCKOUT_DURATION_MINUTES,
  ACCOUNT_LOCKOUT_THRESHOLD,
  getLockRemainingMinutes,
  recordFailedLogin,
} from '../../services/loginLockoutService';

const NOW = new Date('2026-01-01T12:00:00.000Z');
const minutesFromNow = (m: number): Date => new Date(NOW.getTime() + m * 60 * 1000);

describe('getLockRemainingMinutes', () => {
  it('should return 0 when there is no lock', () => {
    expect(getLockRemainingMinutes(null, NOW)).toBe(0);
  });

  it('should return 0 when the lock expired exactly now or earlier', () => {
    expect(getLockRemainingMinutes(NOW, NOW)).toBe(0);
    expect(getLockRemainingMinutes(minutesFromNow(-3), NOW)).toBe(0);
  });

  it('should round partial minutes up so the user never retries too early', () => {
    expect(getLockRemainingMinutes(new Date(NOW.getTime() + 61 * 1000), NOW)).toBe(2);
    expect(getLockRemainingMinutes(minutesFromNow(15), NOW)).toBe(15);
  });

  it('should report at least 1 minute for a lock with seconds left', () => {
    expect(getLockRemainingMinutes(new Date(NOW.getTime() + 500), NOW)).toBe(1);
  });

  it('should treat a lock expiring 1 ms from now as locked and 1 ms ago as free', () => {
    expect(getLockRemainingMinutes(new Date(NOW.getTime() + 1), NOW)).toBe(1);
    expect(getLockRemainingMinutes(new Date(NOW.getTime() - 1), NOW)).toBe(0);
  });

  it('should round exact minute boundaries without drifting up', () => {
    expect(getLockRemainingMinutes(new Date(NOW.getTime() + 60_000), NOW)).toBe(1);
    expect(getLockRemainingMinutes(new Date(NOW.getTime() + 60_001), NOW)).toBe(2);
  });
});

describe('recordFailedLogin (stateful fake of the atomic statement)', () => {
  let row: LockoutRow;
  beforeEach(() => {
    jest.clearAllMocks();
    row = { failedLoginAttempts: 0, lockedUntil: null };
    installLockoutDbFake(row);
  });

  it('should issue exactly one statement and no separate read/write calls', async () => {
    await recordFailedLogin(7, NOW);

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('should count without locking below the threshold', async () => {
    row.failedLoginAttempts = ACCOUNT_LOCKOUT_THRESHOLD - 2;

    const result = await recordFailedLogin(7, NOW);

    expect(result).toEqual({ failedAttempts: ACCOUNT_LOCKOUT_THRESHOLD - 1, locked: false });
    expect(row.lockedUntil).toBeNull();
  });

  it('should lock for the configured duration exactly at the threshold', async () => {
    row.failedLoginAttempts = ACCOUNT_LOCKOUT_THRESHOLD - 1;

    const result = await recordFailedLogin(7, NOW);

    expect(result).toEqual({ failedAttempts: ACCOUNT_LOCKOUT_THRESHOLD, locked: true });
    expect(row.lockedUntil).toEqual(minutesFromNow(ACCOUNT_LOCKOUT_DURATION_MINUTES));
  });

  it('should restart the window at 1 when the lock expired exactly now (boundary)', async () => {
    row.failedLoginAttempts = ACCOUNT_LOCKOUT_THRESHOLD;
    row.lockedUntil = NOW;

    const result = await recordFailedLogin(7, NOW);

    expect(result).toEqual({ failedAttempts: 1, locked: false });
    expect(row.lockedUntil).toBeNull();
  });

  it('should leave a lock that expires 1 ms in the future untouched (boundary)', async () => {
    const until = new Date(NOW.getTime() + 1);
    row.failedLoginAttempts = ACCOUNT_LOCKOUT_THRESHOLD;
    row.lockedUntil = until;

    const result = await recordFailedLogin(7, NOW);

    expect(result.locked).toBe(true);
    expect(row).toEqual({ failedLoginAttempts: ACCOUNT_LOCKOUT_THRESHOLD, lockedUntil: until });
  });

  it('should not extend the lock or inflate the counter when a concurrent failure lands after the lock', async () => {
    // Four failures lock the account at the 5th; a burst of in-flight stragglers follows.
    row.failedLoginAttempts = ACCOUNT_LOCKOUT_THRESHOLD - 1;
    await recordFailedLogin(7, NOW);
    const lockedUntil = row.lockedUntil;

    const later = new Date(NOW.getTime() + 5_000);
    await Promise.all([recordFailedLogin(7, later), recordFailedLogin(7, later), recordFailedLogin(7, later)]);

    expect(row.failedLoginAttempts).toBe(ACCOUNT_LOCKOUT_THRESHOLD);
    expect(row.lockedUntil).toEqual(lockedUntil);
  });

  it('should lock exactly once when failures race across the threshold', async () => {
    row.failedLoginAttempts = ACCOUNT_LOCKOUT_THRESHOLD - 2;

    const results = await Promise.all([1, 2, 3, 4].map(() => recordFailedLogin(7, NOW)));

    expect(results.filter((r) => r.locked)).toHaveLength(3); // 5th, and stragglers that observe the lock
    expect(row.failedLoginAttempts).toBe(ACCOUNT_LOCKOUT_THRESHOLD);
    expect(row.lockedUntil).toEqual(minutesFromNow(ACCOUNT_LOCKOUT_DURATION_MINUTES));
  });

  it('should propagate database errors instead of swallowing them (fail closed)', async () => {
    (prisma.$queryRaw as unknown as jest.Mock).mockRejectedValue(new Error('db down'));

    await expect(recordFailedLogin(7, NOW)).rejects.toThrow('db down');
  });

  it('should throw when the user row no longer exists (fail closed)', async () => {
    (prisma.$queryRaw as unknown as jest.Mock).mockResolvedValue([]);

    await expect(recordFailedLogin(7, NOW)).rejects.toMatchObject({ messageKey: 'USER.NOT_FOUND', statusCode: 404 });
  });
});
