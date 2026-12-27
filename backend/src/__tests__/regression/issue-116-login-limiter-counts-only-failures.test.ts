/**
 * Issue #116 (login lockout / rate limit blocks testers): the per-IP login
 * limiter must count only FAILED logins (401), so shared-network users who log
 * in successfully are never locked out, and the 429 must say how long to wait.
 * (No dedicated rate-limit issue exists; filed under the #116 login-lockout work.)
 */
import { EventEmitter } from 'events';
import type { Request, Response, NextFunction } from 'express';
import { rateLimitLogin, resetRateLimitStore } from '../../middlewares/rateLimitMiddleware';
import { AppError } from '../../errors/AppError';

/** Simulates one login request that ends with the given HTTP status. */
function login(ip: string, status: number): AppError | undefined {
  const res = Object.assign(new EventEmitter(), { statusCode: status, setHeader: jest.fn() });
  const next = jest.fn();
  rateLimitLogin({ ip, headers: {} } as unknown as Request, res as unknown as Response, next as unknown as NextFunction);
  const err = next.mock.calls[0]?.[0] as AppError | undefined;
  if (!err) res.emit('finish'); // controller answered: let the limiter see the outcome
  return err;
}

describe('issue #116: login limiter counts only failed logins', () => {
  beforeEach(() => {
    resetRateLimitStore();
    process.env.RATE_LIMIT_LOGIN_MAX = '3';
  });
  afterEach(() => {
    delete process.env.RATE_LIMIT_LOGIN_MAX;
  });

  it('should never block an IP whose logins all succeed', () => {
    for (let i = 0; i < 20; i++) expect(login('203.0.113.7', 200)).toBeUndefined();
  });

  it('should still block an IP after its failed-login budget is spent, even if it then succeeds', () => {
    for (let i = 0; i < 3; i++) expect(login('203.0.113.8', 401)).toBeUndefined();
    const blocked = login('203.0.113.8', 200);
    expect(blocked).toBeInstanceOf(AppError);
    expect(blocked?.statusCode).toBe(429);
  });

  it('should expose the wait in whole minutes on the 429 so clients can show it', () => {
    for (let i = 0; i < 3; i++) login('203.0.113.9', 401);
    const blocked = login('203.0.113.9', 401);
    expect((blocked?.details as { retryAfterMinutes: number }).retryAfterMinutes).toBe(15);
  });
});
