/**
 * Issue #116 review follow-up: a locked account answers 429 ACCOUNT_LOCKED with a
 * Retry-After header, and that 429 must NOT spend the per-IP failed-login budget
 * (only 401s count), so probing a locked account can neither extend nor exhaust it.
 */
import { EventEmitter } from 'events';
import type { Request, Response, NextFunction } from 'express';
import { rateLimitLogin, resetRateLimitStore } from '../../middlewares/rateLimitMiddleware';
import { AppError } from '../../errors/AppError';

jest.mock('../../lib/prisma', () => ({ __esModule: true, default: { user: { findUnique: jest.fn(), update: jest.fn() }, $queryRaw: jest.fn() } }));
jest.mock('../../utils/passwordHelper', () => ({ comparePassword: jest.fn() }));

import prisma from '../../lib/prisma';
import { login } from '../../controllers/authController';

function limiterPass(ip: string, status: number): AppError | undefined {
  const res = Object.assign(new EventEmitter(), { statusCode: status, setHeader: jest.fn() });
  const next = jest.fn();
  rateLimitLogin({ ip, headers: {} } as unknown as Request, res as unknown as Response, next as unknown as NextFunction);
  const err = next.mock.calls[0]?.[0] as AppError | undefined;
  if (!err) res.emit('finish');
  return err;
}

describe('issue #116: locked-account 429', () => {
  beforeEach(() => {
    resetRateLimitStore();
    process.env.RATE_LIMIT_LOGIN_MAX = '3';
  });
  afterEach(() => {
    delete process.env.RATE_LIMIT_LOGIN_MAX;
  });

  it('should not spend the per-IP failure budget when the response is a 429', () => {
    for (let i = 0; i < 10; i++) expect(limiterPass('198.51.100.5', 429)).toBeUndefined();
    for (let i = 0; i < 3; i++) expect(limiterPass('198.51.100.5', 401)).toBeUndefined();
    expect(limiterPass('198.51.100.5', 401)).toBeInstanceOf(AppError);
  });

  it('should send Retry-After (seconds) with the ACCOUNT_LOCKED 429', async () => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({
      id: 1, email: 'l@example.com', name: 'L', password: 'x', emailVerified: true, isActive: true,
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000), failedLoginAttempts: 5,
    });
    const json = jest.fn();
    const setHeader = jest.fn();
    const res = { status: jest.fn().mockReturnValue({ json }), setHeader } as unknown as Response;
    await login({ body: { email: 'l@example.com', password: 'Whatever1!' } } as Request, res);
    expect(res.status).toHaveBeenCalledWith(429);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', expect.stringMatching(/^\d+$/));
    expect(Number(setHeader.mock.calls[0][1])).toBeGreaterThan(0);
  });
});
