import { format } from 'util';
import { AppError } from '../../errors/AppError';
import { logger } from '../../utils/logger';

/** What console.error would print for the calls made while running `log`. */
function printed(log: () => void): string {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  try {
    log();
    return spy.mock.calls.map((args) => format(...args)).join('\n');
  } finally {
    spy.mockRestore();
  }
}

describe('logger.error output (PR #259)', () => {
  it('should keep the message and stack of a deeply nested cause', () => {
    const prismaError = new Error('Unique constraint failed on the fields: (`code`)');
    const wrapped = new AppError('EXPENSE.FETCH_ERROR', 500, 'FETCH_ERROR', { error: Object.assign(new Error('query failed'), { cause: prismaError }) });

    const output = printed(() => logger.error('request failed', { error: wrapped }));

    expect(output).toContain('Unique constraint failed on the fields');
    expect(output).toMatch(/Unique constraint failed[^\n]*\n\s+at /);
  });

  it('should not print emails, passwords, password hashes or tokens found in an error', () => {
    const hash = `$2b$10$${'a'.repeat(53)}`;
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VySWQiOjF9.c2lnbmF0dXJl';
    const error = new Error(`Invalid create: { email: "jo@example.com", password: "Hunter2!x", passwordHash: "${hash}" } ${jwt}`);

    const output = printed(() => logger.error('Signup error', error));

    expect(output).toContain('Invalid create');
    for (const secret of ['jo@example.com', 'Hunter2!x', hash, jwt]) {
      expect(output).not.toContain(secret);
    }
  });

  it('should mask cookies, Basic credentials, URL credentials and API keys', () => {
    const error = Object.assign(new Error('fetch https://admin:s3cretpw@db.example.test/x failed, Basic dXNlcjpwYXNzd29yZA=='), {
      headers: { cookie: 'sid=abc123; theme=x', 'set-cookie': ['sid=def456', 'rt=ghi789'], 'x-api-key': 'key-000111' },
    });

    const output = printed(() => logger.error('upstream failed', error));

    expect(output).toContain('upstream failed');
    for (const secret of ['s3cretpw', 'dXNlcjpwYXNzd29yZA', 'abc123', 'def456', 'ghi789', 'key-000111']) {
      expect(output).not.toContain(secret);
    }
  });

  it.each(['a', 'a.', 'password', 'eyJa.'])('should mask a very long "%s" message quickly and truncate it', (unit) => {
    const error = new Error(unit.repeat(100_000 / unit.length));
    const started = Date.now();

    const output = printed(() => logger.error('huge', error));

    expect(Date.now() - started).toBeLessThan(2000);
    expect(output.length).toBeLessThan(25_000);
  });
});
