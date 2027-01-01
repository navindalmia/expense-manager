/**
 * Simple logger utility for backend
 * In production, this can be connected to an error tracking service
 */

import { inspect } from 'util';

type LogLevel = 'error' | 'warn' | 'info' | 'debug';

const LOG_LEVELS: Record<LogLevel, number> = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const currentLogLevel: LogLevel = process.env.NODE_ENV === 'production' ? 'error' : 'debug';

function shouldLog(level: LogLevel): boolean {
  return LOG_LEVELS[level] <= LOG_LEVELS[currentLogLevel];
}

// Error text can echo request data (Prisma prints the query arguments), so mask it before printing.
// Every quantifier is bounded, and the text is truncated first, so a huge message cannot stall the server.
const MAX_ERROR_TEXT = 20_000;
const SECRET_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/(cookie["']?\s{0,5}[:=]\s{0,5})(\[[^\]]{0,4000}\]?|"[^"]{0,4000}"?|'[^']{0,4000}'?|[^\n'"]{1,4000})/gi, '$1[redacted]'],
  [/((?:password|token|secret|authorization|api[-_]?key)\w{0,40}["']?\s{0,5}[:=]\s{0,5})(["'`])(?:\\.|(?!\2)[^\\]){0,4000}\2?/gi, '$1$2[redacted]$2'],
  [/\b([a-z][a-z0-9+.-]{0,20}:\/\/)[^\s/@'"]{1,200}@/gi, '$1[redacted]@'],
  [/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g, '[redacted-hash]'],
  [/\beyJ[\w-]{1,2000}\.[\w-]{1,4000}\.[\w-]{1,2000}/g, '[redacted-token]'],
  [/\b(Bearer|Basic)\s{1,5}[\w.+/=-]{8,4000}/g, '$1 [redacted]'],
  [/[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/g, '[redacted-email]'],
];

/** The whole error, including nested causes and stacks, which console's default depth collapses to [Error]. */
function describeError(error: unknown): string {
  const full = inspect(error, { depth: 8, breakLength: Infinity });
  const text = full.length > MAX_ERROR_TEXT ? `${full.slice(0, MAX_ERROR_TEXT)}… [truncated]` : full;
  return SECRET_PATTERNS.reduce((masked, [pattern, replacement]) => masked.replace(pattern, replacement), text);
}

export const logger = {
  error(message: string, error?: unknown, context: Record<string, unknown> = {}) {
    if (shouldLog('error')) {
      const detail = error === undefined ? '' : describeError(error);
      console.error(`[ERROR] ${message}`, detail, context);
      // In a real app, you might want to send this to an error tracking service
      // e.g., Sentry.captureException(error, { extra: context });
    }
  },
  
  warn(message: string, context: Record<string, unknown> = {}) {
    if (shouldLog('warn')) {
      console.warn(`[WARN] ${message}`, context);
    }
  },
  
  info(message: string, context: Record<string, unknown> = {}) {
    if (shouldLog('info')) {
      console.log(`[INFO] ${message}`, context);
    }
  },
  
  debug(message: string, context: Record<string, unknown> = {}) {
    if (shouldLog('debug')) {
      console.log(`[DEBUG] ${message}`, context);
    }
  },
};
