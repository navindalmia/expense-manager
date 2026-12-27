/**
 * Regression #116 — login lockout never reset its failure counter.
 *
 * Bug: after the 15-minute lock expired, failedLoginAttempts stayed at 5, so the
 * very next single wrong password made it 6 >= threshold and re-locked the
 * account at once. The locked response also said only "try again later" (English
 * only, no time remaining) and used 429, which testers mistook for the rate limiter.
 *
 * Uses a small stateful in-memory fake of the user row so the assertions describe
 * observable state (counter / lock), not the exact Prisma call shape.
 */

import { Request, Response } from 'express';
import { login } from '../../controllers/authController';
import prisma from '../../lib/prisma';
import * as passwordHelper from '../../utils/passwordHelper';
import i18next from '../../utils/i18n';

jest.mock('../../utils/jwtHelper', () => ({ generateToken: jest.fn().mockReturnValue('jwt') }));
jest.mock('../../utils/passwordHelper');

interface Row {
  id: number;
  email: string;
  name: string;
  password: string;
  emailVerified: boolean;
  isActive: boolean;
  lockedUntil: Date | null;
  failedLoginAttempts: number;
}

type Data = { failedLoginAttempts?: number | { increment: number }; lockedUntil?: Date | null; lastLogin?: Date };

function installFakeUserTable(row: Row): void {
  const apply = (data: Data): void => {
    if (typeof data.failedLoginAttempts === 'number') row.failedLoginAttempts = data.failedLoginAttempts;
    else if (data.failedLoginAttempts) row.failedLoginAttempts += data.failedLoginAttempts.increment;
    if (data.lockedUntil !== undefined) row.lockedUntil = data.lockedUntil;
  };
  (prisma.user.findUnique as jest.Mock).mockImplementation(async () => ({ ...row }));
  (prisma.user.update as jest.Mock).mockImplementation(async ({ data }: { data: Data }) => {
    apply(data);
    return { ...row };
  });
  (prisma.user.updateMany as jest.Mock).mockImplementation(
    async ({ where, data }: { where: { lockedUntil?: { lte: Date } }; data: Data }) => {
      const lte = where.lockedUntil?.lte;
      if (lte && row.lockedUntil && row.lockedUntil.getTime() <= lte.getTime()) {
        apply(data);
        return { count: 1 };
      }
      return { count: 0 };
    }
  );
}

async function attemptLogin(
  language?: string
): Promise<{ status: number; body: Record<string, unknown> }> {
  let status = 0;
  let body: Record<string, unknown> = {};
  const res = {
    setHeader: jest.fn(),
    status: jest.fn((s: number) => {
      status = s;
      return { json: (b: Record<string, unknown>) => { body = b; } };
    }),
  } as unknown as Response;
  const req = { body: { email: 'u@example.com', password: 'whatever-pw-1' }, language } as unknown as Request;
  await login(req, res);
  return { status, body };
}

describe('Regression #116: login lockout', () => {
  let row: Row;

  beforeAll(async () => {
    // i18n initialises asynchronously from the locale files; wait until both languages are loaded
    if (!i18next.isInitialized) await new Promise<void>((resolve) => i18next.on('initialized', () => resolve()));
    await i18next.loadLanguages(['en', 'fr']);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    row = {
      id: 1, email: 'u@example.com', name: 'U', password: 'hash',
      emailVerified: true, isActive: true, lockedUntil: null, failedLoginAttempts: 0,
    };
    installFakeUserTable(row);
  });

  it('should not re-lock on a single wrong password after the lock has expired', async () => {
    row.failedLoginAttempts = 5;
    row.lockedUntil = new Date(Date.now() - 60 * 1000); // expired a minute ago
    (passwordHelper.comparePassword as jest.Mock).mockResolvedValue(false);

    const { status } = await attemptLogin();

    expect(status).toBe(401);
    expect(row.failedLoginAttempts).toBe(1);
    expect(row.lockedUntil).toBeNull();
  });

  it('should report the minutes remaining, translated, when the account is locked', async () => {
    row.failedLoginAttempts = 5;
    row.lockedUntil = new Date(Date.now() + 10 * 60 * 1000 - 5000);

    const en = await attemptLogin('en');
    expect(en.status).toBe(429);
    expect(en.body.error).toBe('ACCOUNT_LOCKED');
    expect(en.body.message).toContain('10 minutes');

    const fr = await attemptLogin('fr');
    expect(fr.body.message).toContain('10 minutes');
    expect(fr.body.message).toContain('verrouillé');
  });
});
