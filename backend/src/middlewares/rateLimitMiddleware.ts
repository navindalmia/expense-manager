/**
 * Rate Limiting Middleware
 *
 * Fixed-window, in-memory limiter. Per-process state: correct for a single
 * instance (current Render deployment); replace the store with Redis before
 * scaling horizontally.
 *
 * Configuration (all optional, documented in backend/.env.example):
 *   RATE_LIMIT_DISABLED=true            turn limiting off (ignored in production)
 *   RATE_LIMIT_<NAME>_MAX               requests allowed per window
 *   RATE_LIMIT_<NAME>_WINDOW_MS         window length in milliseconds
 *   with <NAME> in LOGIN, SIGNUP, VERIFY_EMAIL, RESEND_VERIFICATION, API
 *
 * The API limiter is the general ceiling on every /api request: one budget per
 * signed-in user (valid token), otherwise per client IP. The narrower limiters
 * below still apply on top of it.
 *
 * Client IP comes from getClientIp() (config/clientIp.ts), which trusts only what
 * Express derives from the configured TRUST_PROXY hop count.
 *
 * Counting modes
 *   all       every request spends budget (signup, verification, resend)
 *   failures  login: only responses ending in 401 spend budget, so successful
 *             logins from a shared network (office/NAT/testers) never lock
 *             anyone out. Successes deliberately do NOT clear the bucket: an
 *             attacker with one valid account could otherwise reset it between
 *             guesses. Requests in flight hold a slot until answered, so a
 *             parallel burst is bounded by the budget too; the per-account lockout
 *             (loginLockoutService) is the primary brute-force control and this
 *             per-IP brake is the backstop against spraying many accounts.
 *
 * The API limiter keeps its counts in express-rate-limit's MemoryStore, which has no key cap:
 * old windows are dropped as time passes instead. The other limiters use the capped store here.
 *
 * KNOWN LIMITS of the in-memory store (single Render instance only):
 *   - counters reset on every restart, deploy or free-tier sleep/wake;
 *   - with more than one instance each keeps its own counters, so the effective
 *     limit multiplies. Move the store to Redis (or similar) BEFORE scaling out.
 */

import { Request, Response, NextFunction, RequestHandler } from 'express';
import { rateLimit, MemoryStore } from 'express-rate-limit';
import { AppError } from '../errors/AppError';
import { getClientIp } from '../config/clientIp';
import { verifyToken } from '../utils/jwtHelper';

interface WindowEntry {
  count: number;
  resetTime: number; // epoch ms
}

export interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

const rateLimitStore = new Map<string, WindowEntry>();
const SWEEP_INTERVAL_MS = 60 * 1000;
/** Hard cap on tracked keys; the oldest entry is evicted beyond it. */
const MAX_STORE_ENTRIES = 10_000;
const MAX_KEY_PART_LENGTH = 254;
let sweepTimer: NodeJS.Timeout | undefined;

/** Removes expired entries so the store cannot grow without bound. */
export function sweepExpiredEntries(now: number = Date.now()): void {
  for (const [key, entry] of rateLimitStore) {
    if (entry.resetTime <= now) rateLimitStore.delete(key);
  }
}

/** Keeps the store bounded: sweep expired keys, then evict the oldest if still full. */
function enforceStoreCap(now: number): void {
  if (rateLimitStore.size < MAX_STORE_ENTRIES) return;
  sweepExpiredEntries(now);
  if (rateLimitStore.size >= MAX_STORE_ENTRIES) {
    const oldest = rateLimitStore.keys().next();
    if (!oldest.done) rateLimitStore.delete(oldest.value);
  }
}

/** Starts the periodic sweep once; unref'd so it never keeps the process alive. */
function ensureSweepTimer(): void {
  if (sweepTimer) return;
  sweepTimer = setInterval(() => sweepExpiredEntries(), SWEEP_INTERVAL_MS);
  sweepTimer.unref();
}

/** Test helper: empties the store. */
export function resetRateLimitStore(): void {
  rateLimitStore.clear();
  pendingStore.clear();
  void apiStore.resetAll();
}

/** Test helper: number of tracked keys. */
export function rateLimitStoreSize(): number {
  return rateLimitStore.size;
}

/** Limiting is off only when explicitly requested, and never in production. */
function isRateLimitDisabled(): boolean {
  return process.env.RATE_LIMIT_DISABLED === 'true' && process.env.NODE_ENV !== 'production';
}

function readPositiveInt(name: string, fallback: number): number {
  const parsed = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

const HOUR_MS = 60 * 60 * 1000;

/** Defaults, overridable per limiter through env; read at request time. */
export function getRateLimitConfig(name: 'LOGIN' | 'SIGNUP' | 'VERIFY_EMAIL' | 'RESEND_VERIFICATION' | 'API'): RateLimitConfig {
  const defaults: Record<typeof name, RateLimitConfig> = {
    LOGIN: { maxRequests: 30, windowMs: 15 * 60 * 1000 },
    SIGNUP: { maxRequests: 5, windowMs: HOUR_MS },
    VERIFY_EMAIL: { maxRequests: 10, windowMs: HOUR_MS },
    RESEND_VERIFICATION: { maxRequests: 5, windowMs: HOUR_MS },
    API: { maxRequests: 900, windowMs: 5 * 60 * 1000 },
  };
  return {
    maxRequests: readPositiveInt(`RATE_LIMIT_${name}_MAX`, defaults[name].maxRequests),
    windowMs: readPositiveInt(`RATE_LIMIT_${name}_WINDOW_MS`, defaults[name].windowMs),
  };
}

interface RateLimitOptions {
  /**
   * 'all' (default): every request spends budget.
   * 'failures': a request spends budget only if the response ends in 401.
   */
  count?: 'all' | 'failures';
  /** i18n key of the 429 message. */
  messageKey?: string;
}

const FAILED_AUTH_STATUS = 401;
const SECONDS_PER_MINUTE = 60;

function tooManyRequests(res: Response, resetTime: number, now: number, messageKey: string): AppError {
  const retryAfter = Math.max(1, Math.ceil((resetTime - now) / 1000));
  const retryAfterMinutes = Math.max(1, Math.ceil(retryAfter / SECONDS_PER_MINUTE));
  res.setHeader('Retry-After', String(retryAfter));
  return new AppError(messageKey, 429, 'RATE_LIMIT_EXCEEDED', { retryAfter, retryAfterMinutes });
}

/** Adds one hit to the key's window, opening a new window if none is active. */
function recordHit(key: string, windowMs: number, now: number): void {
  const entry = rateLimitStore.get(key);
  if (entry && entry.resetTime > now) {
    entry.count++;
    return;
  }
  enforceStoreCap(now);
  rateLimitStore.set(key, { count: 1, resetTime: now + windowMs });
}

/** Requests admitted but not yet answered, per key (failures mode only). */
const pendingStore = new Map<string, number>();

/**
 * Failures mode: holds a slot for the request while it is in flight, so a
 * parallel burst cannot all pass the gate before the first 401 is recorded.
 * When the response ends, the slot is released and a 401 becomes a counted
 * failure. A connection closed before the response finished is counted as a
 * failure too (fail closed: the guess may have been evaluated).
 */
function reserveFailureSlot(key: string, windowMs: number, res: Response): void {
  pendingStore.set(key, (pendingStore.get(key) ?? 0) + 1);
  let settled = false;
  const settle = (finished: boolean): void => {
    if (settled) return;
    settled = true;
    const remaining = (pendingStore.get(key) ?? 1) - 1;
    if (remaining > 0) pendingStore.set(key, remaining);
    else pendingStore.delete(key);
    if (!finished || res.statusCode === FAILED_AUTH_STATUS) recordHit(key, windowMs, Date.now());
  };
  res.once('finish', () => settle(true));
  res.once('close', () => settle(false));
}

/**
 * Generic rate limiting middleware factory.
 * @param config Limit and window, or a function returning them (evaluated per request)
 * @param keyFn Function to extract the key (IP, email, etc)
 * @param options Counting mode (see file doc)
 */
export function createRateLimitMiddleware(
  config: RateLimitConfig | (() => RateLimitConfig),
  keyFn: (req: Request) => string,
  options: RateLimitOptions = {}
): RequestHandler {
  const countFailuresOnly = options.count === 'failures';
  const messageKey = options.messageKey ?? 'RATE_LIMIT.EXCEEDED';
  return (req: Request, res: Response, next: NextFunction): void => {
    if (isRateLimitDisabled()) {
      next();
      return;
    }
    ensureSweepTimer();

    const { maxRequests, windowMs } = typeof config === 'function' ? config() : config;
    const key = keyFn(req);
    const now = Date.now();
    const entry = rateLimitStore.get(key);
    const active = entry && entry.resetTime > now ? entry : undefined;

    const inFlight = countFailuresOnly ? (pendingStore.get(key) ?? 0) : 0;
    if (active && active.count + inFlight >= maxRequests) {
      next(tooManyRequests(res, active.resetTime, now, messageKey));
      return;
    }
    if (!active && inFlight >= maxRequests) {
      next(tooManyRequests(res, now + windowMs, now, messageKey));
      return;
    }

    if (countFailuresOnly) {
      reserveFailureSlot(key, windowMs, res);
    } else {
      recordHit(key, windowMs, now);
    }
    next();
  };
}


/**
 * Key for the general limiter. Only a token that verifies names a user, so
 * made-up tokens cannot mint new budgets: they fall back to the client IP.
 */
function apiClientKey(req: Request): string {
  const [scheme, token] = req.headers.authorization?.split(' ') ?? [];
  if (scheme === 'Bearer' && token) {
    try {
      return `api:user:${verifyToken(token).userId}`;
    } catch {
      // Invalid or expired: authMiddleware rejects it; count it against the IP.
    }
  }
  return `api:ip:${getClientIp(req)}`;
}

const apiStore = new MemoryStore();

/**
 * General ceiling for all API requests. Default 900 / 5 min per user or IP.
 * Uses express-rate-limit (a plain per-window count) so that code scanning can see the limit.
 * The window length is read once, at startup; the request budget is read on each request.
 */
export const rateLimitApi: RequestHandler = rateLimit({
  windowMs: getRateLimitConfig('API').windowMs,
  limit: () => getRateLimitConfig('API').maxRequests,
  keyGenerator: apiClientKey,
  store: apiStore,
  skip: () => isRateLimitDisabled(),
  standardHeaders: false,
  legacyHeaders: false,
  handler: (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const { resetTime } = (req as Request & { rateLimit: { resetTime?: Date } }).rateLimit;
    const resetAt = resetTime?.getTime() ?? now + getRateLimitConfig('API').windowMs;
    next(tooManyRequests(res, resetAt, now, 'RATE_LIMIT.API_EXCEEDED'));
  },
});

/**
 * FAILED login attempts per IP (backstop against password spraying; the
 * per-account lockout is the primary control). Default 30 / 15 min, sized so a
 * shared network of testers is not blocked. Successful logins are not counted.
 */
export const rateLimitLogin = createRateLimitMiddleware(
  () => getRateLimitConfig('LOGIN'),
  (req) => `login:${getClientIp(req)}`,
  { count: 'failures' }
);

/** Signups per IP. Default 5 / hour. */
export const rateLimitSignup = createRateLimitMiddleware(
  () => getRateLimitConfig('SIGNUP'),
  (req) => `signup:${getClientIp(req)}`
);

/** Email verification attempts per IP. Default 10 / hour. */
export const rateLimitVerifyEmail = createRateLimitMiddleware(
  () => getRateLimitConfig('VERIFY_EMAIL'),
  (req) => `verify-email:${getClientIp(req)}`
);

/** Resend-verification per target email. Default 5 / hour. */
export const rateLimitResendVerification = createRateLimitMiddleware(
  () => getRateLimitConfig('RESEND_VERIFICATION'),
  (req) => {
    const email: unknown = req.body?.email;
    const normalized = typeof email === 'string' ? email.toLowerCase().slice(0, MAX_KEY_PART_LENGTH) : 'unknown';
    return `resend-verification:${normalized}`;
  }
);

/** Resend-verification per client IP, so one client cannot fan out across many emails. Default 20 / hour. */
export const rateLimitResendVerificationByIp = createRateLimitMiddleware(
  () => ({
    maxRequests: readPositiveInt('RATE_LIMIT_RESEND_VERIFICATION_IP_MAX', 20),
    windowMs: readPositiveInt('RATE_LIMIT_RESEND_VERIFICATION_IP_WINDOW_MS', HOUR_MS),
  }),
  (req) => `resend-verification-ip:${getClientIp(req)}`
);
