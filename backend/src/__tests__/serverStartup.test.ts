/**
 * server.ts is the production entrypoint: it must validate the environment
 * before listening, so a weak or missing JWT_SECRET fails the deploy instead of
 * serving with an unsafe secret.
 */
const savedEnv = { ...process.env };
const listen = jest.fn();

jest.mock('../config/loadEnv', () => ({}));
jest.mock('../app', () => ({ __esModule: true, default: { listen } }));

function bootServer(env: Record<string, string | undefined>): void {
  process.env = { ...savedEnv };
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../server');
  });
}

beforeEach(() => listen.mockClear());
afterEach(() => {
  process.env = { ...savedEnv };
});

describe('server startup', () => {
  it('should refuse to listen when JWT_SECRET is too short in production', () => {
    expect(() => bootServer({ NODE_ENV: 'production', JWT_SECRET: 'short' })).toThrow(/too short/);
    expect(listen).not.toHaveBeenCalled();
  });

  it('should refuse to listen when JWT_SECRET is missing', () => {
    expect(() => bootServer({ NODE_ENV: 'production', JWT_SECRET: undefined })).toThrow(/JWT_SECRET is not set/);
    expect(listen).not.toHaveBeenCalled();
  });

  it('should listen when JWT_SECRET is 32 characters', () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    bootServer({ NODE_ENV: 'production', JWT_SECRET: 'a'.repeat(32), PORT: '4999' });
    expect(listen).toHaveBeenCalledWith('4999', expect.any(Function));
  });
});
