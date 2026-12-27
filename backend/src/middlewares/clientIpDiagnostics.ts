/**
 * Client-IP diagnostics (temporary, opt-in).
 *
 * When LOG_CLIENT_IP_DIAGNOSTICS=true, logs ONE line per request showing how the
 * client IP arrives behind Cloudflare + Render, to debug per-IP rate limiting.
 * Logs only IP-related headers and socket data: never bodies, emails, tokens,
 * Authorization or cookies. Changes no behaviour; always calls next().
 *
 * Uses console.log directly (not utils/logger): the logger drops info/warn when
 * NODE_ENV=production, which would make this invisible on staging.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';

const MAX_HEADER_LENGTH = 200;

interface ClientIpDiagnostics {
  ip: string | undefined;
  ips: string[];
  xForwardedFor: string | null;
  cfConnectingIp: string | null;
  xRealIp: string | null;
  trustProxy: unknown;
  remoteAddress: string | undefined;
}

function headerValue(req: Request, name: string): string | null {
  const raw = req.headers[name];
  if (raw === undefined) return null;
  const joined = Array.isArray(raw) ? raw.join(',') : raw;
  return joined.slice(0, MAX_HEADER_LENGTH);
}

function collectClientIpDiagnostics(req: Request): ClientIpDiagnostics {
  return {
    ip: req.ip,
    ips: (req.ips ?? []).map((ip: string) => ip.slice(0, MAX_HEADER_LENGTH)),
    xForwardedFor: headerValue(req, 'x-forwarded-for'),
    cfConnectingIp: headerValue(req, 'cf-connecting-ip'),
    xRealIp: headerValue(req, 'x-real-ip'),
    trustProxy: req.app?.get('trust proxy'),
    remoteAddress: req.socket?.remoteAddress,
  };
}

export const clientIpDiagnostics: RequestHandler = (
  req: Request,
  _res: Response,
  next: NextFunction,
): void => {
  if (process.env.LOG_CLIENT_IP_DIAGNOSTICS === 'true') {
    try {
      // principles-exempt: P3-console opt-in diagnostic; utils/logger drops info/warn in production so it would be invisible on staging
      console.log('[CLIENT_IP_DIAG]', JSON.stringify({ path: req.path, ...collectClientIpDiagnostics(req) }));
    } catch {
      // Diagnostics must never affect the request.
    }
  }
  next();
};
