/**
 * Client IP resolution: the single place that decides "who is this caller" for
 * rate limiting (and anything else keyed by address).
 *
 * Trust model
 *  - Never read X-Forwarded-For (or any forwarding header) by hand. Express
 *    computes `req.ip` from the `trust proxy` setting: it walks X-Forwarded-For
 *    from the right, skipping exactly `TRUST_PROXY` hops, so entries a client
 *    prepends are ignored. With 0 hops the header is ignored entirely.
 *  - TRUST_PROXY must equal the number of reverse proxies in front of the app.
 *    Too low => req.ip is a proxy address and every user shares one bucket.
 *    Too high => the client can pick its own address and rotate buckets.
 *    The real hop count for staging/prod is measured, not guessed (see
 *    docs/solutions and the LOG_CLIENT_IP_DIAGNOSTICS logging).
 *  - CLIENT_IP_SOURCE=cf-connecting-ip is an explicit opt-in to use the
 *    Cloudflare-set header instead. It is ONLY safe when the origin accepts
 *    traffic exclusively from Cloudflare; otherwise any client can forge it.
 *    A missing or malformed header falls back to the Express value.
 */

import { isIP } from 'net';
import type { Request } from 'express';
import { logger } from '../utils/logger';

export type ClientIpSource = 'express' | 'cf-connecting-ip';

/** Upper bound on trusted hops; a larger value is almost certainly a typo. */
const MAX_TRUST_PROXY_HOPS = 10;
const UNKNOWN_IP = 'unknown';

/**
 * Value for Express' `trust proxy` setting. Only a strict non-negative integer
 * (<= 10) is accepted; anything else is rejected with a warning and falls back
 * to the safe default (1 hop in production, 0 elsewhere).
 */
export function resolveTrustProxy(env: NodeJS.ProcessEnv = process.env): number {
  const fallback = env.NODE_ENV === 'production' ? 1 : 0;
  const raw = env.TRUST_PROXY;
  if (raw === undefined || raw.trim() === '') return fallback;
  const hops = /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : NaN;
  if (!Number.isInteger(hops) || hops > MAX_TRUST_PROXY_HOPS) {
    logger.warn('Ignoring invalid TRUST_PROXY; expected an integer 0-10', { fallback });
    return fallback;
  }
  return hops;
}

/** Selected IP source; unknown values are rejected with a warning and mean "express". */
export function resolveClientIpSource(env: NodeJS.ProcessEnv = process.env): ClientIpSource {
  const raw = (env.CLIENT_IP_SOURCE ?? '').trim().toLowerCase();
  if (raw === '' || raw === 'express') return 'express';
  if (raw === 'cf-connecting-ip') return 'cf-connecting-ip';
  logger.warn('Ignoring invalid CLIENT_IP_SOURCE; expected express or cf-connecting-ip');
  return 'express';
}

function readCloudflareIp(req: Request): string | undefined {
  const header = req.headers?.['cf-connecting-ip'];
  const value = typeof header === 'string' ? header.trim() : undefined;
  return value && isIP(value) !== 0 ? value : undefined;
}

/** The caller's address for per-IP controls; one shared bucket ('unknown') if none is available. */
export function getClientIp(req: Request): string {
  if (resolveClientIpSource() === 'cf-connecting-ip') {
    const cloudflareIp = readCloudflareIp(req);
    if (cloudflareIp) return cloudflareIp;
  }
  return req.ip || UNKNOWN_IP;
}
