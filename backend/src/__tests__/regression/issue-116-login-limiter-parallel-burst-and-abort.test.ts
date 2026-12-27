/**
 * Issue #116 follow-up (found by code review): the failed-login limiter must
 * bound a parallel burst of guesses and must count guesses whose connection is
 * dropped before the response ends.
 */
import { EventEmitter } from 'events';
import type { Request, Response, NextFunction } from 'express';
import { rateLimitLogin, resetRateLimitStore } from '../../middlewares/rateLimitMiddleware';
import { AppError } from '../../errors/AppError';

function start(ip: string, status: number): { res: EventEmitter; err: AppError | undefined } {
  const res = Object.assign(new EventEmitter(), { statusCode: status, setHeader: jest.fn() });
  const next = jest.fn();
  rateLimitLogin({ ip, headers: {} } as unknown as Request, res as unknown as Response, next as unknown as NextFunction);
  return { res, err: next.mock.calls[0][0] as AppError | undefined };
}

describe('issue #116: failed-login limiter under bursts and aborts', () => {
  beforeEach(() => {
    resetRateLimitStore();
    process.env.RATE_LIMIT_LOGIN_MAX = '3';
  });
  afterEach(() => {
    delete process.env.RATE_LIMIT_LOGIN_MAX;
  });

  it('should not admit a parallel burst larger than the failed-login budget', () => {
    const results = Array.from({ length: 40 }, () => start('203.0.113.20', 401));
    expect(results.filter((r) => r.err === undefined)).toHaveLength(3);
  });

  it('should count a guess whose connection closes before the response finishes', () => {
    for (let i = 0; i < 3; i++) start('203.0.113.21', 200).res.emit('close');
    expect(start('203.0.113.21', 200).err).toBeInstanceOf(AppError);
  });

  it('should release the slot of a successful login so shared-network logins continue', () => {
    for (let i = 0; i < 20; i++) {
      const { res, err } = start('203.0.113.22', 200);
      expect(err).toBeUndefined();
      res.emit('finish');
    }
  });
});
