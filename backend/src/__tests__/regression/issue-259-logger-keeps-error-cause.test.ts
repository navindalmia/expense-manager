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
});
