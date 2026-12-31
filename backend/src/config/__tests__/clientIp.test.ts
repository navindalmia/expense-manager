/** Client IP resolution: validated trust-proxy hops, no raw header trust, opt-in Cloudflare source. */
import type { Request } from 'express';
import { getClientIp, resolveClientIpSource, resolveTrustProxy } from '../clientIp';

const savedEnv = { ...process.env };
afterEach(() => {
  process.env = { ...savedEnv };
});

const req = (ip: string | undefined, headers: Record<string, string> = {}): Request =>
  ({ ip, headers }) as unknown as Request;

describe('resolveTrustProxy', () => {
  it.each([
    [{ NODE_ENV: 'production' }, 1],
    [{ NODE_ENV: 'development' }, 0],
    [{ NODE_ENV: 'production', TRUST_PROXY: '2' }, 2],
    [{ NODE_ENV: 'production', TRUST_PROXY: '0' }, 0],
    [{ NODE_ENV: 'production', TRUST_PROXY: ' 3 ' }, 3],
    [{ NODE_ENV: 'production', TRUST_PROXY: '' }, 1],
  ])('should resolve %j to %d hops', (env, hops) => {
    expect(resolveTrustProxy(env as NodeJS.ProcessEnv)).toBe(hops);
  });

  it.each(['2abc', '-1', '1.5', 'true', '99', '1e3'])('should reject invalid TRUST_PROXY=%s and use the safe default', (raw) => {
    expect(resolveTrustProxy({ NODE_ENV: 'production', TRUST_PROXY: raw } as NodeJS.ProcessEnv)).toBe(1);
    expect(resolveTrustProxy({ NODE_ENV: 'development', TRUST_PROXY: raw } as NodeJS.ProcessEnv)).toBe(0);
  });
});

describe('resolveClientIpSource', () => {
  it('should default to express and accept cf-connecting-ip case-insensitively', () => {
    expect(resolveClientIpSource({} as NodeJS.ProcessEnv)).toBe('express');
    expect(resolveClientIpSource({ CLIENT_IP_SOURCE: 'CF-Connecting-IP' } as NodeJS.ProcessEnv)).toBe('cf-connecting-ip');
  });
  it('should fall back to express for unknown values', () => {
    expect(resolveClientIpSource({ CLIENT_IP_SOURCE: 'x-real-ip' } as NodeJS.ProcessEnv)).toBe('express');
  });
});

describe('getClientIp', () => {
  it('should return what Express computed and ignore forged headers by default', () => {
    const r = req('203.0.113.5', { 'x-forwarded-for': '1.2.3.4', 'cf-connecting-ip': '5.6.7.8' });
    expect(getClientIp(r)).toBe('203.0.113.5');
  });

  it('should use one shared bucket when no address is available', () => {
    expect(getClientIp(req(undefined))).toBe('unknown');
  });

  describe('with CLIENT_IP_SOURCE=cf-connecting-ip', () => {
    beforeEach(() => {
      process.env.CLIENT_IP_SOURCE = 'cf-connecting-ip';
    });
    it('should prefer a valid Cloudflare header', () => {
      expect(getClientIp(req('10.0.0.1', { 'cf-connecting-ip': '198.51.100.9' }))).toBe('198.51.100.9');
      expect(getClientIp(req('10.0.0.1', { 'cf-connecting-ip': '2001:db8::1' }))).toBe('2001:db8::1');
    });
    it.each(['not-an-ip', '1.2.3.4, 5.6.7.8', '', '999.1.1.1'])('should fall back to req.ip for malformed header %p', (value) => {
      expect(getClientIp(req('10.0.0.1', { 'cf-connecting-ip': value }))).toBe('10.0.0.1');
    });
    it('should fall back to req.ip when the header is absent', () => {
      expect(getClientIp(req('10.0.0.1'))).toBe('10.0.0.1');
    });
  });
});
