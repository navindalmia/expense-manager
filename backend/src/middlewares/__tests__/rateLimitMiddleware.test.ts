/**
 * Rate limit middleware tests. State is module-level, so every test resets
 * the store and restores the env it touched.
 */

import { EventEmitter } from 'events';
import { Request, Response, NextFunction } from 'express';
import {
  createRateLimitMiddleware,
  getRateLimitConfig,
  rateLimitResendVerification,
  rateLimitResendVerificationByIp,
  rateLimitSignup,
  resetRateLimitStore,
  rateLimitStoreSize,
  sweepExpiredEntries,
} from '../rateLimitMiddleware';
import { AppError } from '../../errors/AppError';

function makeRes(): Response {
  return { setHeader: jest.fn() } as unknown as Response;
}

function run(mw: ReturnType<typeof createRateLimitMiddleware>, req: Partial<Request> = {}): { next: jest.Mock; res: Response } {
  const next = jest.fn();
  const res = makeRes();
  mw(req as Request, res, next as unknown as NextFunction);
  return { next, res };
}

const savedEnv = { ...process.env };
beforeEach(() => {
  resetRateLimitStore();
  delete process.env.RATE_LIMIT_DISABLED;
});
afterEach(() => {
  process.env = { ...savedEnv };
  jest.useRealTimers();
});

describe('createRateLimitMiddleware', () => {
  const mw = () => createRateLimitMiddleware({ maxRequests: 2, windowMs: 60_000 }, () => 'k');

  it('should allow requests under the limit', () => {
    const m = mw();
    expect(run(m).next).toHaveBeenCalledWith();
    expect(run(m).next).toHaveBeenCalledWith();
  });

  it('should return a 429 AppError with the i18n key after the limit', () => {
    const m = mw();
    run(m);
    run(m);
    const { next, res } = run(m);
    const err = next.mock.calls[0][0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(429);
    expect(err.messageKey).toBe('RATE_LIMIT.EXCEEDED');
    expect(err.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', '60');
  });

  it('should reset after the window expires', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const m = createRateLimitMiddleware({ maxRequests: 1, windowMs: 10_000 }, () => 'k');
    run(m);
    jest.setSystemTime(new Date('2026-01-01T00:00:11Z'));
    expect(run(m).next).toHaveBeenCalledWith();
  });

  it('should skip limiting when RATE_LIMIT_DISABLED=true outside production', () => {
    process.env.RATE_LIMIT_DISABLED = 'true';
    process.env.NODE_ENV = 'development';
    const m = mw();
    for (let i = 0; i < 10; i++) expect(run(m).next).toHaveBeenCalledWith();
  });

  it('should ignore RATE_LIMIT_DISABLED in production', () => {
    process.env.RATE_LIMIT_DISABLED = 'true';
    process.env.NODE_ENV = 'production';
    const m = mw();
    run(m);
    run(m);
    expect(run(m).next.mock.calls[0][0]).toBeInstanceOf(AppError);
  });

  it('should track keys independently', () => {
    const m = createRateLimitMiddleware({ maxRequests: 1, windowMs: 60_000 }, (r) => String(r.ip));
    run(m, { ip: 'a' });
    expect(run(m, { ip: 'b' }).next).toHaveBeenCalledWith();
  });
});

describe('store expiry', () => {
  it('should remove expired entries so the store does not grow unbounded', () => {
    const m = createRateLimitMiddleware({ maxRequests: 1, windowMs: 1_000 }, (r) => String(r.ip));
    for (let i = 0; i < 50; i++) run(m, { ip: `ip-${i}` });
    expect(rateLimitStoreSize()).toBe(50);
    sweepExpiredEntries(Date.now() + 2_000);
    expect(rateLimitStoreSize()).toBe(0);
  });

  it('should keep entries whose window is still open', () => {
    const m = createRateLimitMiddleware({ maxRequests: 1, windowMs: 60_000 }, () => 'live');
    run(m);
    sweepExpiredEntries(Date.now() + 1_000);
    expect(rateLimitStoreSize()).toBe(1);
  });
});

describe('getRateLimitConfig', () => {
  it('should use documented defaults', () => {
    expect(getRateLimitConfig('LOGIN')).toEqual({ maxRequests: 30, windowMs: 15 * 60 * 1000 });
    expect(getRateLimitConfig('SIGNUP')).toEqual({ maxRequests: 5, windowMs: 3_600_000 });
  });
  it('should honour env overrides and ignore invalid values', () => {
    process.env.RATE_LIMIT_LOGIN_MAX = '3';
    process.env.RATE_LIMIT_LOGIN_WINDOW_MS = 'abc';
    expect(getRateLimitConfig('LOGIN')).toEqual({ maxRequests: 3, windowMs: 15 * 60 * 1000 });
  });
});

describe('route limiters', () => {
  it('should key resend-verification by lower-cased email', () => {
    process.env.RATE_LIMIT_RESEND_VERIFICATION_MAX = '1';
    run(rateLimitResendVerification, { body: { email: 'A@x.com' } });
    const { next } = run(rateLimitResendVerification, { body: { email: 'a@X.com' } });
    expect(next.mock.calls[0][0]).toBeInstanceOf(AppError);
  });

  it('should key signup by IP', () => {
    process.env.RATE_LIMIT_SIGNUP_MAX = '1';
    run(rateLimitSignup, { ip: '203.0.113.1' });
    expect(run(rateLimitSignup, { ip: '203.0.113.2' }).next).toHaveBeenCalledWith();
    expect(run(rateLimitSignup, { ip: '203.0.113.1' }).next.mock.calls[0][0]).toBeInstanceOf(AppError);
  });
});

describe('resend-verification abuse bounds', () => {
  it('should limit a single IP across many distinct emails', () => {
    process.env.RATE_LIMIT_RESEND_VERIFICATION_IP_MAX = '2';
    const req = { ip: '198.51.100.9' };
    run(rateLimitResendVerificationByIp, req);
    run(rateLimitResendVerificationByIp, req);
    expect(run(rateLimitResendVerificationByIp, req).next.mock.calls[0][0]).toBeInstanceOf(AppError);
  });

  it('should cap the number of tracked keys', () => {
    const m = createRateLimitMiddleware({ maxRequests: 1, windowMs: 3_600_000 }, (r) => String(r.ip));
    for (let i = 0; i < 10_050; i++) run(m, { ip: `k-${i}` });
    expect(rateLimitStoreSize()).toBeLessThanOrEqual(10_000);
  });
});

describe('count: failures mode', () => {
  /** Runs a request and, if allowed, finishes it with the given status. */
  function attempt(m: ReturnType<typeof createRateLimitMiddleware>, status: number, ip = 'a'): AppError | undefined {
    const res = Object.assign(new EventEmitter(), { statusCode: status, setHeader: jest.fn() });
    const next = jest.fn();
    m({ ip } as Request, res as unknown as Response, next as unknown as NextFunction);
    const err = next.mock.calls[0][0] as AppError | undefined;
    if (!err) res.emit('finish');
    return err;
  }
  const failuresMw = () =>
    createRateLimitMiddleware({ maxRequests: 2, windowMs: 60_000 }, (r) => String(r.ip), { count: 'failures' });

  it.each([200, 201, 400, 403, 429, 500])('should not spend budget on a %d response', (status) => {
    const m = failuresMw();
    for (let i = 0; i < 10; i++) expect(attempt(m, status)).toBeUndefined();
    expect(rateLimitStoreSize()).toBe(0);
  });

  it('should block exactly after maxRequests failures (boundary)', () => {
    const m = failuresMw();
    expect(attempt(m, 401)).toBeUndefined();
    expect(attempt(m, 401)).toBeUndefined();
    expect(attempt(m, 401)).toBeInstanceOf(AppError);
  });

  it('should keep a blocked IP blocked even when the next attempt would have succeeded', () => {
    const m = failuresMw();
    attempt(m, 401);
    attempt(m, 401);
    expect(attempt(m, 200)).toBeInstanceOf(AppError);
  });

  it('should not clear earlier failures when a success happens in between', () => {
    const m = failuresMw();
    attempt(m, 401);
    attempt(m, 200);
    attempt(m, 401);
    expect(attempt(m, 200)).toBeInstanceOf(AppError);
  });

  it('should reset the failure budget when the window expires', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const m = failuresMw();
    attempt(m, 401);
    attempt(m, 401);
    jest.setSystemTime(new Date('2026-01-01T00:01:01Z'));
    expect(attempt(m, 401)).toBeUndefined();
  });

  it('should isolate shared-network failures per IP', () => {
    const m = failuresMw();
    attempt(m, 401, 'a');
    attempt(m, 401, 'a');
    expect(attempt(m, 401, 'b')).toBeUndefined();
  });

  it('should admit at most maxRequests concurrent requests before any response (burst bound)', () => {
    const m = failuresMw();
    const inflight = Array.from({ length: 50 }, () => {
      const res = Object.assign(new EventEmitter(), { statusCode: 401, setHeader: jest.fn() });
      const next = jest.fn();
      m({ ip: 'a' } as Request, res as unknown as Response, next as unknown as NextFunction);
      return { res, next };
    });
    const admitted = inflight.filter(({ next }) => next.mock.calls[0][0] === undefined).length;
    expect(admitted).toBe(2);
    inflight.forEach(({ res }) => res.emit('finish'));
  });

  it('should free the in-flight slot when a request ends without a 401', () => {
    const m = failuresMw();
    for (let i = 0; i < 20; i++) expect(attempt(m, 200)).toBeUndefined();
  });

  it('should count a request whose connection closes before the response finishes', () => {
    const m = failuresMw();
    for (let i = 0; i < 2; i++) {
      const res = Object.assign(new EventEmitter(), { statusCode: 200, setHeader: jest.fn() });
      m({ ip: 'a' } as Request, res as unknown as Response, jest.fn() as unknown as NextFunction);
      res.emit('close');
    }
    expect(attempt(m, 200)).toBeInstanceOf(AppError);
  });

  it('should not double count when close follows finish', () => {
    const m = failuresMw();
    const res = Object.assign(new EventEmitter(), { statusCode: 401, setHeader: jest.fn() });
    m({ ip: 'a' } as Request, res as unknown as Response, jest.fn() as unknown as NextFunction);
    res.emit('finish');
    res.emit('close');
    expect(attempt(m, 200)).toBeUndefined();
  });

  it('should honour the store cap when many IPs fail', () => {
    const m = createRateLimitMiddleware({ maxRequests: 1, windowMs: 3_600_000 }, (r) => String(r.ip), { count: 'failures' });
    for (let i = 0; i < 10_050; i++) attempt(m, 401, `u-${i}`);
    expect(rateLimitStoreSize()).toBeLessThanOrEqual(10_000);
  });

  it('should report retry seconds and whole minutes (rounded up) on the 429', () => {
    const m = createRateLimitMiddleware({ maxRequests: 1, windowMs: 90_000 }, () => 'k', { count: 'failures' });
    attempt(m, 401);
    const err = attempt(m, 401);
    expect(err?.details).toEqual({ retryAfter: 90, retryAfterMinutes: 2 });
  });
});
