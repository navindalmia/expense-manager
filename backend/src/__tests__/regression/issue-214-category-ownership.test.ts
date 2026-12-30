/**
 * Issue #214 (S2): only a category's creator may rename or enable it, built-ins
 * are never editable, and neither action may produce a duplicate name. Runs the
 * real router, controller and service against an in-memory category table.
 */
import express from 'express';
import type { AddressInfo } from 'net';
import prisma from '../../lib/prisma';
import categoryRoutes from '../../routes/categoryRoutes';
import { errorHandler } from '../../middlewares/errorHandler';

jest.mock('../../lib/prisma');
jest.mock('../../middlewares/authMiddleware', () => ({
  authMiddleware: (
    req: { user?: { id: number }; headers: Record<string, string> },
    _res: unknown,
    next: () => void
  ) => {
    req.user = { id: Number(req.headers['x-user']) };
    next();
  },
}));

const OWNER = 1;
const OTHER = 2;

interface Row {
  id: number;
  code: string;
  label: string;
  userId: number | null;
  isActive: boolean;
}

describe('issue #214: category ownership', () => {
  let rows: Row[];

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    rows = [
      { id: 1, code: 'FOOD', label: 'Food', userId: null, isActive: true },
      { id: 2, code: 'CUSTOM_PADEL', label: 'Padel', userId: OWNER, isActive: true },
      { id: 3, code: 'CUSTOM_GYM', label: 'Gym', userId: OWNER, isActive: false },
      { id: 4, code: 'CUSTOM_SQUASH', label: 'Squash', userId: OTHER, isActive: true },
    ];
    (prisma.user.findUnique as jest.Mock).mockResolvedValue({ isActive: true });
    (prisma.category.findUnique as jest.Mock).mockImplementation(async ({ where }: { where: { id: number } }) =>
      rows.find((r) => r.id === where.id) ?? null
    );
    (prisma.category.findMany as jest.Mock).mockImplementation(
      async ({ where }: { where: { OR: { userId: number | null }[]; isActive?: boolean } }) =>
        rows.filter(
          (r) =>
            where.OR.some((c) => c.userId === r.userId) &&
            (where.isActive === undefined || r.isActive === where.isActive)
        )
    );
    (prisma.category.update as jest.Mock).mockImplementation(
      async ({ where, data }: { where: { id: number }; data: Partial<Row> }) =>
        Object.assign(rows.find((r) => r.id === where.id) as Row, data)
    );
  });

  afterEach(() => jest.restoreAllMocks());

  async function patch(path: string, userId: number, body?: object): Promise<{ status: number; body: { code?: string; data?: object } }> {
    const app = express();
    app.use(express.json());
    app.use('/api/categories', categoryRoutes);
    app.use(errorHandler);
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/categories${path}`, {
        method: 'PATCH',
        headers: { 'x-user': String(userId), 'content-type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const text = await res.text();
      return { status: res.status, body: text.startsWith('{') ? JSON.parse(text) : {} };
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  it('should rename the label and keep the code when the creator renames', async () => {
    const res = await patch('/2', OWNER, { label: '  Padel club ' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      id: 2, code: 'CUSTOM_PADEL', label: 'Padel club', isActive: true, isBuiltIn: false, isOwn: true,
    });
  });

  it('should allow a case-only rename of the same category', async () => {
    expect((await patch('/2', OWNER, { label: 'PADEL' })).status).toBe(200);
  });

  it.each([
    ['another member', 2, OTHER],
    ['a built-in', 1, OWNER],
  ])('should refuse 403 to rename or enable %s', async (_name, id, userId) => {
    for (const res of [await patch(`/${id}`, userId, { label: 'Mine' }), await patch(`/${id}/enable`, userId)]) {
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('CATEGORY_NOT_OWNER');
    }
    expect(prisma.category.update).not.toHaveBeenCalled();
  });

  it('should answer 404 for a missing category', async () => {
    expect((await patch('/99', OWNER, { label: 'x' })).body.code).toBe('CATEGORY_NOT_FOUND');
    expect((await patch('/99/enable', OWNER)).body.code).toBe('CATEGORY_NOT_FOUND');
  });

  it.each([' food ', 'gym'])('should refuse 409 a rename colliding with %s', async (label) => {
    const res = await patch('/2', OWNER, { label });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CATEGORY_NAME_EXISTS');
    expect(prisma.category.update).not.toHaveBeenCalled();
  });

  it("should allow a rename to another member's category name", async () => {
    expect((await patch('/2', OWNER, { label: 'squash' })).status).toBe(200);
  });

  it("should allow enabling a row that shares another member's category name", async () => {
    (rows[2] as Row).label = 'squash';
    expect((await patch('/3/enable', OWNER)).status).toBe(200);
  });

  it('should re-enable an own disabled category and be idempotent', async () => {
    expect((await patch('/3/enable', OWNER)).body.data).toMatchObject({ id: 3, isActive: true });
    expect((await patch('/3/enable', OWNER)).status).toBe(200);
    expect(prisma.category.update).toHaveBeenCalledTimes(1);
  });

  it('should refuse 409 to enable into a duplicate of an active category', async () => {
    const gym = rows[2] as Row;
    gym.label = 'padel ';
    const res = await patch('/3/enable', OWNER);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CATEGORY_NAME_EXISTS');
    expect(gym.isActive).toBe(false);
  });

  it.each(['/abc', '/abc/enable'])('should answer 400 for the non-numeric id in %s', async (path) => {
    expect((await patch(path, OWNER, { label: 'x' })).status).toBe(400);
  });

  it('should answer 400 for a blank or emoji label', async () => {
    expect((await patch('/2', OWNER, { label: '   ' })).status).toBe(400);
    expect((await patch('/2', OWNER, { label: 'Padel 🎾' })).status).toBe(400);
  });
});
