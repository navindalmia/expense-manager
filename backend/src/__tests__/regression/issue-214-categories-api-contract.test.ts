/**
 * Issue #214: category API contract. POST answers 200 for a matched/reactivated
 * row and 201 only for a new one; PATCH disable maps through the DTO (no userId);
 * the body groupId is a strict positive int; an old client (no groupId) still
 * works; dedupe precedence is own > built-in > another member, ties by order.
 */
import { Request, Response, NextFunction } from 'express';
import * as categoryController from '../../controllers/categoryController';
import * as categoryService from '../../services/categoryService';
import { createCategorySchema, listCategoriesQuerySchema } from '../../schemas/categorySchema';
import prisma from '../../lib/prisma';
import { mockCategoryPick } from '../helpers/categoryPickFake';
import express from 'express';
import type { AddressInfo } from 'net';
import i18next from '../../utils/i18n';
import { i18nMiddleware } from '../../middlewares/i18nMiddleware';
import { errorHandler } from '../../middlewares/errorHandler';
import { AppError } from '../../errors/AppError';

jest.mock('../../lib/prisma');

const USER_ID = 1;

function run(handler: (req: Request, res: Response, next: NextFunction) => Promise<void>, req: Partial<Request>) {
  const out = { status: 0, body: undefined as unknown };
  const res = {
    status: jest.fn((code: number) => {
      out.status = code;
      return res;
    }),
    json: jest.fn((b: unknown) => {
      out.body = b;
      return res;
    }),
  } as unknown as Response;
  const next = jest.fn();
  return handler({ user: { id: USER_ID }, body: {}, params: {}, query: {}, ...req } as unknown as Request, res, next).then(
    () => ({ ...out, next })
  );
}

const row = (id: number, label: string, userId: number | null) => ({
  id, code: `C_${id}`, label, userId, isActive: true,
});

describe('issue #214: categories API contract', () => {
  beforeEach(() => jest.resetAllMocks());
  // resetAllMocks clears call state but keeps spyOn replacements; restore them.
  afterEach(() => jest.restoreAllMocks());

  it('should answer 200 when create matched an existing row and 201 when it inserted a new one', async () => {
    const dto = { id: 9, code: 'C', label: 'Padel', isActive: true, isBuiltIn: false, isOwn: true };
    const spy = jest.spyOn(categoryService, 'createCategory');
    spy.mockResolvedValueOnce({ category: dto, created: false });
    expect((await run(categoryController.createCategory, { body: { label: 'Padel' } })).status).toBe(200);
    spy.mockResolvedValueOnce({ category: dto, created: true });
    expect((await run(categoryController.createCategory, { body: { label: 'Padel' } })).status).toBe(201);
  });

  it('should report created false for a matched row and true for an inserted one at the service', async () => {
    (prisma.category.findMany as jest.Mock).mockResolvedValueOnce([row(1, 'Food', null)]);
    expect((await categoryService.createCategory(USER_ID, 'food')).created).toBe(false);
    (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.category.findUnique as jest.Mock).mockResolvedValue(null);
    (prisma.category.create as jest.Mock).mockResolvedValue(row(2, 'Gym', USER_ID));
    expect((await categoryService.createCategory(USER_ID, 'Gym')).created).toBe(true);
  });

  it('should return the disabled category as a DTO without userId or createdAt from the real service', async () => {
    (prisma.category.findUnique as jest.Mock).mockResolvedValue(row(9, 'Padel', USER_ID));
    (prisma.category.update as jest.Mock).mockResolvedValue({
      ...row(9, 'Padel', USER_ID),
      isActive: false,
      createdAt: new Date('2026-01-01'),
    });
    const { body } = await run(categoryController.disableCategory, { params: { id: '9' } as never });
    const data = (body as { data: object }).data;
    expect(data).not.toHaveProperty('userId');
    expect(data).not.toHaveProperty('createdAt');
  });

  it('should map a disabled row through the DTO in the service', async () => {
    (prisma.category.findUnique as jest.Mock).mockResolvedValue(row(9, 'Padel', USER_ID));
    (prisma.category.update as jest.Mock).mockResolvedValue({ ...row(9, 'Padel', USER_ID), isActive: false });
    const result = await categoryService.disableCategory(USER_ID, 9);
    expect(result).toEqual({ id: 9, code: 'C_9', label: 'Padel', isActive: false, isBuiltIn: false, isOwn: true });
  });

  it('should reject a boolean, array or string groupId in the POST body but coerce the query string', () => {
    expect(createCategorySchema.safeParse({ label: 'x', groupId: true }).success).toBe(false);
    expect(createCategorySchema.safeParse({ label: 'x', groupId: [7] }).success).toBe(false);
    expect(createCategorySchema.safeParse({ label: 'x', groupId: 7 }).success).toBe(true);
    expect(listCategoriesQuerySchema.safeParse({ groupId: '7' }).success).toBe(true);
  });

  it('should serve an old client without groupId on both GET and POST with no group lookup', async () => {
    (prisma.category.findMany as jest.Mock).mockResolvedValue([row(1, 'Food', null)]);
    expect((await run(categoryController.getCategories, {})).status).toBe(200);
    expect((await run(categoryController.createCategory, { body: { label: 'food' } })).status).toBe(200);
    expect(prisma.group.findUnique).not.toHaveBeenCalled();
  });

  it('should prefer own over built-in and keep the lowest id on a same-precedence tie', async () => {
    (prisma.group.findUnique as jest.Mock).mockResolvedValue({
      id: 7, isActive: true, createdById: USER_ID, members: [],
    });
    (prisma.category.findMany as jest.Mock).mockResolvedValue([
      row(1, 'Food', null),
      row(2, 'food', USER_ID),
      row(3, 'Gym', 5),
      row(4, 'gym ', 6),
    ]);
    const result = await categoryService.listCategories(USER_ID, 7);
    expect(result.map((c) => c.id)).toEqual([2, 3]);
  });

  it('should answer 404 CATEGORY.NOT_FOUND when creating an expense with a disabled category', async () => {
    mockCategoryPick([{ id: 5, userId: USER_ID, isActive: false }]);
    await expect(categoryService.assertCategoryPickable(USER_ID, 7, 5)).rejects.toMatchObject({
      statusCode: 404,
      message: 'CATEGORY.NOT_FOUND',
    });
  });

  it('should render the 409 CATEGORY.CREATE_CONFLICT AppError as a translated body in en and fr', async () => {
    if (!i18next.isInitialized) {
      await new Promise<void>((resolve) => i18next.on('initialized', () => resolve()));
    }
    await i18next.loadLanguages(['en', 'fr']);
    const app = express();
    app.use(i18nMiddleware);
    app.get('/conflict', (_req, _res, next) => {
      next(new AppError('CATEGORY.CREATE_CONFLICT', 409, 'CATEGORY_CREATE_CONFLICT'));
    });
    app.use(errorHandler);
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    const call = async (lang: string): Promise<{ status: number; body: { error: string; code: string } }> => {
      const res = await fetch(`http://127.0.0.1:${port}/conflict`, { headers: { 'accept-language': lang } });
      return { status: res.status, body: (await res.json()) as { error: string; code: string } };
    };
    try {
      const en = await call('en');
      const fr = await call('fr');
      expect(en.status).toBe(409);
      expect(en.body.code).toBe('CATEGORY_CREATE_CONFLICT');
      expect(en.body.error).toBe(i18next.t('CATEGORY.CREATE_CONFLICT', { lng: 'en' }));
      expect(en.body.error).not.toBe('CATEGORY.CREATE_CONFLICT');
      expect(fr.body.code).toBe('CATEGORY_CREATE_CONFLICT');
      expect(fr.body.error).toBe(i18next.t('CATEGORY.CREATE_CONFLICT', { lng: 'fr' }));
      expect(fr.body.error).not.toBe(en.body.error);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
