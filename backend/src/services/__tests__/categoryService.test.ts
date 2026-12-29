/**
 * Category Service Tests
 *
 * Covers the extensible-Category ownership model (KTD7): a category is
 * either system/global (userId null, visible to everyone) or a
 * user-owned custom category (visible to everyone for selection, but
 * only disableable by its owner). See
 * docs/plans/2026-08-31-001-feat-intelligence-layer-themes-labels-autocomplete-plan.md
 * Implementation Unit U2.
 */

import * as categoryService from '../categoryService';
import prisma from '../../lib/prisma';
import { mockCategoryPick } from '../../__tests__/helpers/categoryPickFake';
import { AppError } from '../../errors/AppError';
import { accessibleGroupWhere } from '../groupGuards';
import { Prisma } from '@prisma/client';

jest.mock('../../lib/prisma');

const OWNER_ID = 1;
const OTHER_USER_ID = 2;
const GROUP_ID = 7;
const activeGroup = {
  id: GROUP_ID,
  isActive: true,
  createdById: OWNER_ID,
  members: [{ id: OWNER_ID }, { id: OTHER_USER_ID }],
};

describe('CategoryService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('listCategories', () => {
    const row = (id: number, label: string, userId: number | null, isActive = true) => ({
      id,
      code: userId === null ? label.toUpperCase() : `CUSTOM_${id}`,
      label,
      userId,
      isActive,
    });

    it('without groupId returns built-ins and own active categories as DTOs (no userId)', async () => {
      (prisma.category.findMany as jest.Mock).mockResolvedValue([
        row(1, 'Food', null),
        row(8, 'Book Club', OWNER_ID),
      ]);

      const result = await categoryService.listCategories(OWNER_ID);

      expect(prisma.category.findMany).toHaveBeenCalledWith({
        where: { isActive: true, OR: [{ userId: null }, { userId: OWNER_ID }] },
        select: expect.any(Object),
        orderBy: [{ label: 'asc' }, { id: 'asc' }],
      });
      expect(prisma.group.findUnique).not.toHaveBeenCalled();
      expect(result).toEqual([
        { id: 1, code: 'FOOD', label: 'Food', isActive: true, isBuiltIn: true, isOwn: false },
        { id: 8, code: 'CUSTOM_8', label: 'Book Club', isActive: true, isBuiltIn: false, isOwn: true },
      ]);
      expect(result[0]).not.toHaveProperty('userId');
    });

    it('with groupId adds categories used by an expense in that group to the picker predicate', async () => {
      (prisma.group.findUnique as jest.Mock).mockResolvedValue(activeGroup);
      (prisma.category.findMany as jest.Mock).mockResolvedValue([row(20, 'Padel', OTHER_USER_ID)]);

      const result = await categoryService.listCategories(OWNER_ID, GROUP_ID);

      expect(prisma.category.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isActive: true,
            OR: [{ userId: null }, { userId: OWNER_ID }, { expenses: { some: { groupId: GROUP_ID } } }],
          },
        })
      );
      expect(result).toEqual([
        { id: 20, code: 'CUSTOM_20', label: 'Padel', isActive: true, isBuiltIn: false, isOwn: false },
      ]);
    });

    it('shows a normalized name once: own wins over built-in and another member', async () => {
      (prisma.group.findUnique as jest.Mock).mockResolvedValue(activeGroup);
      (prisma.category.findMany as jest.Mock).mockResolvedValue([
        row(30, 'padel', OTHER_USER_ID),
        row(31, ' Padel ', OWNER_ID),
        row(1, 'Food', null),
        row(32, 'FOOD', OTHER_USER_ID),
      ]);

      const result = await categoryService.listCategories(OWNER_ID, GROUP_ID);

      expect(result.map((c) => c.id)).toEqual([31, 1]);
    });

    it('rejects a group the caller is not a member of with 403', async () => {
      (prisma.group.findUnique as jest.Mock).mockResolvedValue({ ...activeGroup, createdById: 99, members: [] });

      await expect(categoryService.listCategories(OWNER_ID, GROUP_ID)).rejects.toThrow('GROUP.NOT_MEMBER');
      expect(prisma.category.findMany).not.toHaveBeenCalled();
    });

    it('rejects an inactive or missing group with 404', async () => {
      (prisma.group.findUnique as jest.Mock).mockResolvedValue({ ...activeGroup, isActive: false });

      await expect(categoryService.listCategories(OWNER_ID, GROUP_ID)).rejects.toThrow('GROUP.NOT_FOUND');
    });
  });

  describe('createCategory', () => {
    const created = { id: 9, code: 'CUSTOM_BOOK_CLUB', label: 'Book Club', userId: OWNER_ID, isActive: true };

    beforeEach(() => {
      (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
      (prisma.category.findUnique as jest.Mock).mockResolvedValue(null);
    });

    it('generates a unique slugified code and persists it with the caller\'s userId', async () => {
      (prisma.category.create as jest.Mock).mockResolvedValue(created);

      const { category: result } = await categoryService.createCategory(OWNER_ID, 'Book Club');

      expect(prisma.category.create).toHaveBeenCalledWith({
        data: { code: 'CUSTOM_BOOK_CLUB', label: 'Book Club', userId: OWNER_ID, isActive: true },
        select: expect.any(Object),
      });
      expect(result).toEqual({
        id: 9,
        code: 'CUSTOM_BOOK_CLUB',
        label: 'Book Club',
        isActive: true,
        isBuiltIn: false,
        isOwn: true,
      });
    });

    it('appends a disambiguating suffix when the slugified code collides with an existing one', async () => {
      (prisma.category.findUnique as jest.Mock)
        .mockResolvedValueOnce({ id: 1, code: 'CUSTOM_BOOK_CLUB' })
        .mockResolvedValueOnce(null);
      (prisma.category.create as jest.Mock).mockResolvedValue({ ...created, code: 'CUSTOM_BOOK_CLUB_2' });

      await categoryService.createCategory(OWNER_ID, 'Book Club');

      expect(prisma.category.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ code: 'CUSTOM_BOOK_CLUB_2' }) })
      );
    });

    it('retries with a new code when a concurrent create wins the code (P2002)', async () => {
      const conflict = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: 'test',
      });
      (prisma.category.create as jest.Mock)
        .mockRejectedValueOnce(conflict)
        .mockResolvedValueOnce({ ...created, code: 'CUSTOM_BOOK_CLUB_2' });
      (prisma.category.findUnique as jest.Mock)
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 50, code: 'CUSTOM_BOOK_CLUB' })
        .mockResolvedValueOnce(null);

      const { category: result } = await categoryService.createCategory(OWNER_ID, 'Book Club');

      expect(prisma.category.create).toHaveBeenCalledTimes(2);
      expect(result.code).toBe('CUSTOM_BOOK_CLUB_2');
    });

    it('returns an existing built-in for a normalized name match without inserting', async () => {
      (prisma.category.findMany as jest.Mock).mockResolvedValueOnce([
        { id: 1, code: 'FOOD', label: 'Food', userId: null, isActive: true },
      ]);

      const { category: result } = await categoryService.createCategory(OWNER_ID, '  food ');

      expect(result.id).toBe(1);
      expect(result.isBuiltIn).toBe(true);
      expect(prisma.category.create).not.toHaveBeenCalled();
      expect(prisma.category.update).not.toHaveBeenCalled();
    });

    it('returns a category another member uses in the same group (AE3) without inserting', async () => {
      (prisma.group.findUnique as jest.Mock).mockResolvedValue(activeGroup);
      (prisma.category.findMany as jest.Mock).mockResolvedValueOnce([
        { id: 20, code: 'CUSTOM_PADEL', label: 'Padel', userId: OTHER_USER_ID, isActive: true },
      ]);

      const { category: result } = await categoryService.createCategory(OWNER_ID, 'padel ', GROUP_ID);

      expect(result).toMatchObject({ id: 20, isOwn: false });
      expect(prisma.category.create).not.toHaveBeenCalled();
      expect(prisma.category.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            isActive: true,
            OR: [{ userId: null }, { userId: OWNER_ID }, { expenses: { some: { groupId: GROUP_ID } } }],
          },
        })
      );
    });

    it('prefers the caller\'s own match over another member\'s when both match', async () => {
      (prisma.category.findMany as jest.Mock).mockResolvedValueOnce([
        { id: 20, code: 'CUSTOM_PADEL', label: 'Padel', userId: OTHER_USER_ID, isActive: true },
        { id: 21, code: 'CUSTOM_PADEL_2', label: 'PADEL', userId: OWNER_ID, isActive: true },
      ]);

      const { category: result } = await categoryService.createCategory(OWNER_ID, 'Padel');

      expect(result.id).toBe(21);
    });

    it('reactivates the caller\'s own disabled match instead of creating', async () => {
      (prisma.category.findMany as jest.Mock)
        .mockResolvedValueOnce([]) // no active match
        .mockResolvedValueOnce([{ id: 40, code: 'CUSTOM_PADEL', label: 'Padel', userId: OWNER_ID, isActive: false }]);
      (prisma.category.update as jest.Mock).mockResolvedValue({
        id: 40,
        code: 'CUSTOM_PADEL',
        label: 'Padel',
        userId: OWNER_ID,
        isActive: true,
      });

      const { category: result } = await categoryService.createCategory(OWNER_ID, 'PADEL');

      expect(prisma.category.update).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 40 }, data: { isActive: true } })
      );
      expect(prisma.category.create).not.toHaveBeenCalled();
      expect(result).toMatchObject({ id: 40, isActive: true, isOwn: true });
      expect(prisma.category.findMany).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({ where: { userId: OWNER_ID, isActive: false } })
      );
    });

    it('does not reactivate a disabled category with a different name', async () => {
      (prisma.category.findMany as jest.Mock).mockImplementation(({ where }: { where: { isActive: boolean } }) =>
        Promise.resolve(
          where.isActive ? [] : [{ id: 40, code: 'CUSTOM_PADEL', label: 'Padel', userId: OWNER_ID, isActive: false }]
        )
      );
      (prisma.category.create as jest.Mock).mockResolvedValue(created);

      await categoryService.createCategory(OWNER_ID, 'Book Club');

      expect(prisma.category.update).not.toHaveBeenCalled();
      expect(prisma.category.create).toHaveBeenCalledTimes(1);
    });

    it('matches labels containing % or _ literally (no wildcard)', async () => {
      (prisma.category.findMany as jest.Mock).mockResolvedValueOnce([
        { id: 60, code: 'CUSTOM_A', label: 'a%c', userId: OWNER_ID, isActive: true },
      ]);
      (prisma.category.create as jest.Mock).mockResolvedValue({ ...created, id: 61, label: 'abc' });

      const { category: result } = await categoryService.createCategory(OWNER_ID, 'abc');

      expect(result.id).toBe(61);
      expect(prisma.category.create).toHaveBeenCalled();
    });

    it('rejects a group the caller is not a member of', async () => {
      (prisma.group.findUnique as jest.Mock).mockResolvedValue({ ...activeGroup, createdById: 99, members: [] });

      await expect(categoryService.createCategory(OWNER_ID, 'Padel', GROUP_ID)).rejects.toThrow('GROUP.NOT_MEMBER');
      expect(prisma.category.create).not.toHaveBeenCalled();
    });
  });

  describe('assertCategoryPickable', () => {
    it('allows a built-in and the caller\'s own active category with a single lookup', async () => {
      mockCategoryPick([
        { id: 1, userId: null, isActive: true },
        { id: 2, userId: OWNER_ID, isActive: true },
      ]);

      await expect(categoryService.assertCategoryPickable(OWNER_ID, GROUP_ID, 1)).resolves.toBeUndefined();
      await expect(categoryService.assertCategoryPickable(OWNER_ID, GROUP_ID, 2)).resolves.toBeUndefined();
      expect(prisma.expense.findFirst).not.toHaveBeenCalled();
    });

    it('allows another member\'s category when an expense in the group uses it', async () => {
      mockCategoryPick([{ id: 3, userId: OTHER_USER_ID, isActive: true }], [{ groupId: GROUP_ID, categoryId: 3 }]);

      await expect(categoryService.assertCategoryPickable(OWNER_ID, GROUP_ID, 3)).resolves.toBeUndefined();
      expect(prisma.category.findFirst).toHaveBeenCalledWith({
        where: {
          id: 3,
          isActive: true,
          OR: [{ userId: null }, { userId: OWNER_ID }, { expenses: { some: { groupId: GROUP_ID } } }],
        },
        select: { id: true },
      });
    });

    it.each([
      ['missing', []],
      ['disabled own', [{ id: 4, userId: OWNER_ID, isActive: false }]],
      ['disabled built-in', [{ id: 4, userId: null, isActive: false }]],
      ['foreign and unused in the group', [{ id: 4, userId: OTHER_USER_ID, isActive: true }]],
    ])('throws the same CATEGORY.NOT_FOUND 404 for %s', async (_name, rows) => {
      mockCategoryPick(rows);

      await expect(categoryService.assertCategoryPickable(OWNER_ID, GROUP_ID, 4)).rejects.toMatchObject({
        statusCode: 404,
        code: 'CATEGORY_NOT_FOUND',
        messageKey: 'CATEGORY.NOT_FOUND',
      });
    });
  });

  describe('disableCategory', () => {
    it('disables a category the caller owns', async () => {
      (prisma.category.findUnique as jest.Mock).mockResolvedValue({
        id: 9,
        userId: OWNER_ID,
        isActive: true,
      });
      (prisma.category.update as jest.Mock).mockResolvedValue({
        id: 9,
        userId: OWNER_ID,
        isActive: false,
      });

      const result = await categoryService.disableCategory(OWNER_ID, 9);

      expect(prisma.category.update).toHaveBeenCalledWith({
        where: { id: 9 },
        data: { isActive: false },
        select: expect.any(Object),
      });
      expect(result.isActive).toBe(false);
    });

    it('throws AppError when the category does not exist', async () => {
      (prisma.category.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(categoryService.disableCategory(OWNER_ID, 999)).rejects.toThrow(AppError);
      await expect(categoryService.disableCategory(OWNER_ID, 999)).rejects.toThrow('CATEGORY.NOT_FOUND');
    });

    it('throws AppError when a different user owns the category', async () => {
      (prisma.category.findUnique as jest.Mock).mockResolvedValue({
        id: 9,
        userId: OTHER_USER_ID,
        isActive: true,
      });

      await expect(categoryService.disableCategory(OWNER_ID, 9)).rejects.toThrow(AppError);
      await expect(categoryService.disableCategory(OWNER_ID, 9)).rejects.toThrow('CATEGORY.NOT_OWNER');
    });

    it('throws AppError when the category is a system category (userId null)', async () => {
      (prisma.category.findUnique as jest.Mock).mockResolvedValue({
        id: 1,
        userId: null,
        isActive: true,
      });

      await expect(categoryService.disableCategory(OWNER_ID, 1)).rejects.toThrow('CATEGORY.NOT_OWNER');
    });

    it('throws AppError when the category is already disabled', async () => {
      (prisma.category.findUnique as jest.Mock).mockResolvedValue({
        id: 9,
        userId: OWNER_ID,
        isActive: false,
      });

      await expect(categoryService.disableCategory(OWNER_ID, 9)).rejects.toThrow('CATEGORY.ALREADY_DISABLED');
    });
  });

  describe('getCategoryUsage', () => {
    const builtIn = { id: 1, code: 'FOOD', label: 'Food', userId: null, isActive: true };
    const own = { id: 8, code: 'CUSTOM_PADEL', label: 'Padel', userId: OWNER_ID, isActive: true };

    beforeEach(() => {
      (prisma.category.findMany as jest.Mock).mockResolvedValue([builtIn, own]);
      (prisma.group.findMany as jest.Mock).mockResolvedValue([{ id: 7 }, { id: 9 }]);
      (prisma.expense.groupBy as jest.Mock).mockResolvedValue([
        { categoryId: 8, groupId: 7, _count: { _all: 2 } },
        { categoryId: 8, groupId: 9, _count: { _all: 3 } },
      ]);
    });

    it('counts groups and expenses per category, zero when unused', async () => {
      const result = await categoryService.getCategoryUsage(OWNER_ID);

      expect(result).toEqual([
        { id: 1, code: 'FOOD', label: 'Food', isActive: true, isBuiltIn: true, isOwn: false, groupCount: 0, expenseCount: 0 },
        { id: 8, code: 'CUSTOM_PADEL', label: 'Padel', isActive: true, isBuiltIn: false, isOwn: true, groupCount: 2, expenseCount: 5 },
      ]);
    });

    it('lists only built-ins and own rows and counts only accessible groups', async () => {
      await categoryService.getCategoryUsage(OWNER_ID);

      expect(prisma.category.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { isActive: true, OR: [{ userId: null }, { userId: OWNER_ID }] } })
      );
      expect(prisma.group.findMany).toHaveBeenCalledWith({
        where: accessibleGroupWhere(OWNER_ID),
        select: { id: true },
      });
      expect(prisma.expense.groupBy).toHaveBeenCalledWith({
        by: ['categoryId', 'groupId'],
        where: { categoryId: { in: [1, 8] }, groupId: { in: [7, 9] } },
        _count: { _all: true },
      });
    });

    it('adds own disabled rows only when asked', async () => {
      await categoryService.getCategoryUsage(OWNER_ID, true);

      expect(prisma.category.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { OR: [{ userId: null, isActive: true }, { userId: OWNER_ID }] } })
      );
    });
  });
});
