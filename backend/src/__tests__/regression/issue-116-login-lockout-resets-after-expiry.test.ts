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
import { installLockoutDbFake } from '../helpers/lockoutDbFake';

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

type Data = { failedLoginAttempts?: number; lockedUntil?: Date | null; lastLogin?: Date };

function installFakeUserTable(row: Row): void {
  installLockoutDbFake(row);
  (prisma.user.findUnique as jest.Mock).mockImplementation(async () => ({ ...row }));
  // Successful-login reset goes through user.update
  (prisma.user.update as jest.Mock).mockImplementation(async ({ data }: { data: Data }) => {
    if (typeof data.failedLoginAttempts === 'number') row.failedLoginAttempts = data.failedLoginAttempts;
    if (data.lockedUntil !== undefined) row.lockedUntil = data.lockedUntil;
    return { ...row };
  });
}

async function attemptLogin(
  language?: string,
  password = 'whatever-pw-1'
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
  const req = { body: { email: 'u@example.com', password }, language } as unknown as Request;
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

  describe('full lock -> expire -> relock lifecycle (fake clock)', () => {
    beforeEach(() => jest.useFakeTimers({ now: new Date('2026-01-01T12:00:00.000Z') }));
    afterEach(() => jest.useRealTimers());

    it('should lock on the 5th wrong password, free after 15 min, then need 5 fresh failures', async () => {
      (passwordHelper.comparePassword as jest.Mock).mockResolvedValue(false);

      for (let i = 1; i <= 5; i++) expect((await attemptLogin()).status).toBe(401);
      expect(row.failedLoginAttempts).toBe(5);
      expect((await attemptLogin()).status).toBe(429);

      jest.setSystemTime(Date.now() + 15 * 60 * 1000 - 1); // 1 ms before expiry: still locked
      expect((await attemptLogin()).status).toBe(429);
      jest.setSystemTime(Date.now() + 1); // exactly expired
      expect((await attemptLogin()).status).toBe(401); // invalid credentials, NOT locked
      expect(row.failedLoginAttempts).toBe(1);
      expect(row.lockedUntil).toBeNull();

      for (let i = 2; i <= 5; i++) expect((await attemptLogin()).status).toBe(401);
      expect((await attemptLogin()).status).toBe(429); // 5 fresh failures lock again
    });

    it('should accept the correct password right after expiry and clear the counter', async () => {
      row.failedLoginAttempts = 5;
      row.lockedUntil = new Date(Date.now()); // expires exactly now
      (passwordHelper.comparePassword as jest.Mock).mockResolvedValue(true);

      const { status } = await attemptLogin();

      expect(status).toBe(200);
      expect(row.failedLoginAttempts).toBe(0);
      expect(row.lockedUntil).toBeNull();
    });
  });

  it('should reset a partial failure streak on a successful login', async () => {
    row.failedLoginAttempts = 3;
    (passwordHelper.comparePassword as jest.Mock).mockResolvedValue(true);

    const { status } = await attemptLogin();

    expect(status).toBe(200);
    expect(row.failedLoginAttempts).toBe(0);
  });

  it('should reject even the correct password while locked, without touching the DB or bcrypt', async () => {
    const lockedUntil = new Date(Date.now() + 10 * 60 * 1000 - 5000);
    row.failedLoginAttempts = 5;
    row.lockedUntil = lockedUntil;
    (passwordHelper.comparePassword as jest.Mock).mockResolvedValue(true);

    const { status, body } = await attemptLogin('en', 'the-correct-password');

    expect(status).toBe(429);
    expect(body.error).toBe('ACCOUNT_LOCKED');
    expect(passwordHelper.comparePassword).not.toHaveBeenCalled();
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
    expect(row).toEqual(expect.objectContaining({ failedLoginAttempts: 5, lockedUntil }));
  });

  it('should report the minutes remaining, translated, when the account is locked', async () => {
    row.failedLoginAttempts = 5;
    row.lockedUntil = new Date(Date.now() + 10 * 60 * 1000 - 5000);

    const en = await attemptLogin('en');
    expect(en.status).toBe(429);
    expect(en.body.error).toBe('ACCOUNT_LOCKED');
    expect(en.body.details).toEqual({ retryAfterMinutes: 10 });
    expect(en.body.message).toBe(
      'Too many failed login attempts. Your account is locked. Please try again in 10 minutes.'
    );

    const fr = await attemptLogin('fr');
    expect(fr.body.message).toBe(
      'Trop de tentatives de connexion échouées. Votre compte est verrouillé. Veuillez réessayer dans 10 minutes.'
    );
  });

  it('should use the singular form when 1 minute remains (EN and FR)', async () => {
    row.failedLoginAttempts = 5;
    row.lockedUntil = new Date(Date.now() + 30 * 1000);

    expect((await attemptLogin('en')).body.message).toContain('in 1 minute.');
    expect((await attemptLogin('fr')).body.message).toContain('dans 1 minute.');
  });

  it('should fall back to English when the request language is missing or unsupported', async () => {
    row.failedLoginAttempts = 5;
    row.lockedUntil = new Date(Date.now() + 5 * 60 * 1000 - 1000);

    expect((await attemptLogin(undefined)).body.message).toContain('Please try again in 5 minutes');
    expect((await attemptLogin('de')).body.message).toContain('Please try again in 5 minutes');
  });

  it('should fail closed with a 500 (never 401 or 200) when the failure write errors', async () => {
    (passwordHelper.comparePassword as jest.Mock).mockResolvedValue(false);
    (prisma.$queryRaw as unknown as jest.Mock).mockRejectedValue(new Error('db down'));

    const { status } = await attemptLogin();

    expect(status).toBe(500);
    expect(row.lockedUntil).toBeNull();
  });
});
