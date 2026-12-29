/**
 * Issue #233: signed-in and other API routes had no general request limit.
 */
import type { AddressInfo } from 'net';
import type { Server } from 'http';
import app from '../../app';
import prisma from '../../lib/prisma';
import { resetRateLimitStore } from '../../middlewares/rateLimitMiddleware';
import { generateToken } from '../../utils/jwtHelper';

const ENV_KEYS = ['RATE_LIMIT_API_MAX', 'RATE_LIMIT_API_WINDOW_MS', 'RATE_LIMIT_DISABLED', 'NODE_ENV'] as const;

describe('issue #233: general API rate limit', () => {
  const original = ENV_KEYS.map((key) => [key, process.env[key]] as const);

  let server: Server;
  let base: string;

  beforeAll((done) => {
    server = app.listen(0, '127.0.0.1', () => {
      base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      done();
    });
  });
  afterAll((done) => {
    server.close(done);
  });

  beforeEach(() => {
    resetRateLimitStore();
    (prisma.currency.findMany as jest.Mock).mockResolvedValue([]);
    process.env.RATE_LIMIT_API_MAX = '3';
    delete process.env.RATE_LIMIT_DISABLED;
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  async function call(path: string, token?: string, language = 'en') {
    const headers: Record<string, string> = { 'Accept-Language': language };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${base}${path}`, { headers });
    const body = (res.headers.get('content-type')?.includes('json') ? await res.json() : {}) as {
      code?: string;
      error?: string;
    };
    return { status: res.status, retryAfter: res.headers.get('retry-after'), body };
  }
  const get = (token?: string, language = 'en') => call('/api/currencies', token, language);

  async function spend(token?: string): Promise<void> {
    for (let i = 0; i < 3; i++) expect((await get(token)).status).toBe(200);
  }

  it('should answer 429 with Retry-After and a translated message when the budget is spent', async () => {
    await spend();
    const blocked = await get();
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(blocked.body.error).toBe('Too many requests. Please try again in 5 minutes.');
    expect(Number(blocked.retryAfter)).toBeGreaterThan(0);
    expect((await get(undefined, 'fr')).body.error).toBe('Trop de requêtes. Veuillez réessayer dans 5 minutes.');
  });

  it('should limit signed-in routes before authentication runs', async () => {
    for (let i = 0; i < 3; i++) expect((await call('/api/groups')).status).toBe(401);
    expect((await call('/api/groups')).status).toBe(429);
  });

  it('should give each signed-in user a budget separate from others on the same address', async () => {
    await spend(generateToken(1));
    expect((await get(generateToken(1))).status).toBe(429);
    expect((await get(generateToken(2))).status).toBe(200);
    expect((await get()).status).toBe(200);
  });

  it('should count requests carrying an invalid token against the address', async () => {
    await spend();
    expect((await get('not-a-real-token')).status).toBe(429);
  });

  it('should never limit the health check', async () => {
    for (let i = 0; i < 10; i++) expect((await call('/')).status).toBe(200);
  });

  it('should honour RATE_LIMIT_DISABLED outside production only', async () => {
    process.env.RATE_LIMIT_DISABLED = 'true';
    for (let i = 0; i < 6; i++) expect((await get()).status).toBe(200);
    process.env.NODE_ENV = 'production';
    await spend();
    expect((await get()).status).toBe(429);
  });

  it('should not limit normal use at the default budget', async () => {
    delete process.env.RATE_LIMIT_API_MAX;
    const token = generateToken(7);
    for (let i = 0; i < 200; i++) expect((await get(token)).status).toBe(200);
  });
});
