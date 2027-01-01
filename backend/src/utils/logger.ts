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
const SECRET_PATTERNS: ReadonlyArray<[RegExp, string]> = [
  [/(\b\w*(?:password|token|secret|authorization|api_?key)\w*["']?\s*[:=]\s*)(["'`])(?:\\.|(?!\2)[^\\])*\2/gi, '$1$2[redacted]$2'],
  [/\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}/g, '[redacted-hash]'],
  [/\beyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[redacted-token]'],
  [/\bBearer\s+[\w.-]+/g, 'Bearer [redacted]'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[redacted-email]'],
];

/** The whole error, including nested causes and stacks, which console's default depth collapses to [Error]. */
function describeError(error: unknown): string {
  return SECRET_PATTERNS.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    inspect(error, { depth: 8 }),
  );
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
