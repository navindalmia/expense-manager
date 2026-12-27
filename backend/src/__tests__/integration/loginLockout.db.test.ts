/**
 * Real-Postgres check of the atomic failed-login statement (services/loginLockoutService.ts).
 *
 * Opt-in: runs only when LOCKOUT_IT_DATABASE_URL points at a migrated, DISPOSABLE database
 * (it creates and deletes its own user row). Otherwise the suite is skipped so default
 * `npm test` needs no database.
 *
 *   LOCKOUT_IT_DATABASE_URL=postgresql://admin:...@localhost:5432/expense_db?schema=public npx jest loginLockout.db
 */
jest.unmock('../../lib/prisma');
// lib/prisma builds its client at import time from DATABASE_URL, so point it at the disposable DB first.
if (process.env.LOCKOUT_IT_DATABASE_URL) process.env.DATABASE_URL = process.env.LOCKOUT_IT_DATABASE_URL;

import { PrismaClient } from '@prisma/client';
import {
  ACCOUNT_LOCKOUT_DURATION_MINUTES,
  ACCOUNT_LOCKOUT_THRESHOLD,
  recordFailedLogin,
} from '../../services/loginLockoutService';

const url = process.env.LOCKOUT_IT_DATABASE_URL;
const maybeDescribe = url ? describe : describe.skip;

maybeDescribe('recordFailedLogin against real Postgres', () => {
  let client: PrismaClient;
  let userId = 0;

  beforeAll(async () => {
    client = new PrismaClient({ datasources: { db: { url: url as string } } });
    const user = await client.user.create({ data: { name: 'lockout-it', email: `lockout-it-${Date.now()}@example.com` } });
    userId = user.id;
  });
  afterAll(async () => {
    await client.user.delete({ where: { id: userId } });
    await client.$disconnect();
  });
  beforeEach(async () => {
    await client.user.update({ where: { id: userId }, data: { failedLoginAttempts: 0, lockedUntil: null } });
  });

  it('should lock exactly at the threshold with one statement', async () => {
    const now = new Date();
    for (let i = 1; i < ACCOUNT_LOCKOUT_THRESHOLD; i++) {
      expect((await recordFailedLogin(userId, now)).locked).toBe(false);
    }
    const last = await recordFailedLogin(userId, now);
    expect(last).toEqual({ failedAttempts: ACCOUNT_LOCKOUT_THRESHOLD, locked: true });
    const row = await client.user.findUniqueOrThrow({ where: { id: userId } });
    expect(row.lockedUntil?.getTime()).toBe(now.getTime() + ACCOUNT_LOCKOUT_DURATION_MINUTES * 60_000);
  });

  it('should restart the window after expiry (counter 1, no lock)', async () => {
    const now = new Date();
    await client.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: ACCOUNT_LOCKOUT_THRESHOLD, lockedUntil: new Date(now.getTime() - 1) },
    });
    expect(await recordFailedLogin(userId, now)).toEqual({ failedAttempts: 1, locked: false });
  });

  it('should count every failure and lock once when 20 failures race', async () => {
    const now = new Date();
    await Promise.all(Array.from({ length: 20 }, () => recordFailedLogin(userId, now)));
    const row = await client.user.findUniqueOrThrow({ where: { id: userId } });
    expect(row.failedLoginAttempts).toBe(ACCOUNT_LOCKOUT_THRESHOLD); // stragglers after the lock are not counted
    expect(row.lockedUntil?.getTime()).toBe(now.getTime() + ACCOUNT_LOCKOUT_DURATION_MINUTES * 60_000);
  });
});
