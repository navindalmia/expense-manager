/**
 * Login lockout policy (services/loginLockoutService.ts)
 */

import prisma from '../../lib/prisma';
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
});

describe('recordFailedLogin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.user.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
  });

  it('should reset only an expired lock before counting the new failure', async () => {
    (prisma.user.update as jest.Mock).mockResolvedValue({ failedLoginAttempts: 1 });

    await recordFailedLogin(7, NOW);

    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: 7, lockedUntil: { lte: NOW } },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
    const order = [
      (prisma.user.updateMany as jest.Mock).mock.invocationCallOrder[0],
      (prisma.user.update as jest.Mock).mock.invocationCallOrder[0],
    ];
    expect(order[0]).toBeLessThan(order[1]!);
  });

  it('should not lock below the threshold', async () => {
    (prisma.user.update as jest.Mock).mockResolvedValue({ failedLoginAttempts: ACCOUNT_LOCKOUT_THRESHOLD - 1 });

    const result = await recordFailedLogin(7, NOW);

    expect(result).toEqual({ failedAttempts: ACCOUNT_LOCKOUT_THRESHOLD - 1, locked: false });
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
  });

  it('should lock for the configured duration exactly at the threshold', async () => {
    (prisma.user.update as jest.Mock).mockResolvedValueOnce({ failedLoginAttempts: ACCOUNT_LOCKOUT_THRESHOLD });

    const result = await recordFailedLogin(7, NOW);

    expect(result).toEqual({ failedAttempts: ACCOUNT_LOCKOUT_THRESHOLD, locked: true });
    expect(prisma.user.update).toHaveBeenLastCalledWith({
      where: { id: 7 },
      data: { lockedUntil: minutesFromNow(ACCOUNT_LOCKOUT_DURATION_MINUTES) },
    });
  });

  it('should use an atomic increment so concurrent failures are not lost', async () => {
    (prisma.user.update as jest.Mock).mockResolvedValue({ failedLoginAttempts: 2 });

    await Promise.all([recordFailedLogin(7, NOW), recordFailedLogin(7, NOW)]);

    const incrementCalls = (prisma.user.update as jest.Mock).mock.calls.filter(
      ([arg]) => arg.data.failedLoginAttempts !== undefined
    );
    expect(incrementCalls).toHaveLength(2);
    incrementCalls.forEach(([arg]) => expect(arg.data.failedLoginAttempts).toEqual({ increment: 1 }));
  });

  it('should propagate database errors instead of swallowing them (fail closed)', async () => {
    (prisma.user.update as jest.Mock).mockRejectedValue(new Error('db down'));

    await expect(recordFailedLogin(7, NOW)).rejects.toThrow('db down');
  });
});
