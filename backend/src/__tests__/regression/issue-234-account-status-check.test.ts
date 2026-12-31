/** Issue #234: a signed-in request is accepted only while its account exists and is active. */
import http from 'http';
import { AddressInfo } from 'net';
import app from '../../app';
import prisma from '../../lib/prisma';
import { generateToken } from '../../utils/jwtHelper';
import { authMiddleware } from '../../middlewares/authMiddleware';
import { requireActiveAccount } from '../../middlewares/activeAccountMiddleware';
import authRoutes from '../../routes/authRoutes';
import categoryRoutes from '../../routes/categoryRoutes';
import currencyRoutes from '../../routes/currencyRoutes';
import expenseRoutes from '../../routes/expenseRoutes';
import groupRoutes from '../../routes/groupRoutes';
import labelRoutes from '../../routes/labelRoutes';
import themeRoutes from '../../routes/themeRoutes';

interface RouterLayer {
  handle: unknown;
  route?: { path: string; stack: { handle: unknown }[] };
}

describe('issue #234: account status is checked on signed-in requests', () => {
  let server: http.Server;
  let base: string;
  beforeAll(async () => {
    server = http.createServer(app);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
  });
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.group.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.expense.findMany as jest.Mock).mockResolvedValue([]);
  });

  const account = (row: { isActive: boolean } | null): void => {
    (prisma.user.findUnique as jest.Mock).mockResolvedValue(row);
  };
  const call = (path: string, method = 'GET', language = 'en'): Promise<Response> =>
    fetch(`${base}${path}`, {
      method,
      headers: { Authorization: `Bearer ${generateToken(1)}`, 'Accept-Language': language },
    });

  const paths = [
    '/api/auth/me',
    '/api/groups',
    '/api/expenses',
    '/api/categories',
    '/api/labels',
    '/api/themes',
  ];

  it.each(paths)('should answer 401 on %s when the account is inactive', async (path) => {
    account({ isActive: false });
    const response = await call(path);
    expect(response.status).toBe(401);
    expect(((await response.json()) as { code: string }).code).toBe('ACCOUNT_INACTIVE');
    expect(prisma.expense.findMany).not.toHaveBeenCalled();
    expect(prisma.group.findMany).not.toHaveBeenCalled();
  });

  it('should answer 401 when the account no longer exists', async () => {
    account(null);
    expect((await call('/api/expenses')).status).toBe(401);
    expect(prisma.expense.findMany).not.toHaveBeenCalled();
  });

  it('should not write anything for an inactive account', async () => {
    account({ isActive: false });
    expect((await call('/api/currencies', 'POST')).status).toBe(401);
    expect(prisma.currency.create).not.toHaveBeenCalled();
  });

  it('should translate the message', async () => {
    account({ isActive: false });
    const body = (await (await call('/api/expenses', 'GET', 'fr')).json()) as { error: string };
    expect(body.error).toBe('Ce compte a été désactivé.');
  });

  it('should deny the request when the status lookup fails', async () => {
    (prisma.user.findUnique as jest.Mock).mockRejectedValue(new Error('db down'));
    expect((await call('/api/expenses')).status).toBe(500);
    expect(prisma.expense.findMany).not.toHaveBeenCalled();
  });

  it('should let an active account through', async () => {
    account({ isActive: true });
    expect((await call('/api/expenses')).status).toBe(200);
  });

  it('should check the account on every route that checks the token', () => {
    const routers = [authRoutes, categoryRoutes, currencyRoutes, expenseRoutes, groupRoutes, labelRoutes, themeRoutes];
    let protectedRoutes = 0;
    for (const router of routers) {
      const layers = router.stack as unknown as RouterLayer[];
      // Router-level middleware and per-route handlers, in the order they run.
      const shared = layers.filter((l) => !l.route).map((l) => l.handle);
      for (const layer of layers) {
        if (!layer.route) continue;
        const handles = [...shared, ...layer.route.stack.map((l) => l.handle)];
        const at = handles.indexOf(authMiddleware);
        if (at === -1) continue;
        protectedRoutes += 1;
        expect({ path: layer.route.path, next: handles[at + 1] }).toEqual({
          path: layer.route.path,
          next: requireActiveAccount,
        });
      }
    }
    expect(protectedRoutes).toBeGreaterThan(20);
  });
});
