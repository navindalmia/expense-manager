/**
 * Issue #214: disabling a category must not hide the past expense from title
 * suggestions; only its category is withheld. The debounced category suggestion
 * carries the category object so the client can always label the selection.
 */
import * as expenseService from '../../services/expenseService';
import { CATEGORY_PUBLIC_SELECT } from '../../services/categoryService';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

const USER_ID = 1;
const DISABLED = { id: 12, code: 'CUSTOM_PADEL', label: 'Padel', isActive: false };
const FOOD = { id: 2, code: 'FOOD', label: 'Food', isActive: true };

const candidate = (category: typeof DISABLED) => ({
  id: 5, title: 'Padel', amount: 10, categoryId: category.id, category, labelId: 3, themeId: 4,
  expenseDate: new Date('2026-01-01'), splitWith: [{ id: USER_ID }],
});

const match = (categoryId?: number) => ({
  expenseId: 5, title: 'Padel', amount: 10, splitWithIds: [], ...(categoryId === undefined ? {} : { categoryId }),
});

describe('issue #214: suggestions whose category was disabled', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.group.findMany as jest.Mock).mockResolvedValue([{ id: 7 }]);
    (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.category.findFirst as jest.Mock).mockResolvedValue(null);
  });

  it('should restrict candidates by category ownership only, not by active state', async () => {
    (prisma.expense.findMany as jest.Mock).mockResolvedValue([]);

    await expenseService.findSimilarExpenses(USER_ID, 'padel');

    const where = (prisma.expense.findMany as jest.Mock).mock.calls[0][0].where;
    expect(where.category).toEqual({ OR: [{ userId: null }, { userId: USER_ID }] });
  });

  it('should keep the match but omit categoryId and category when the category is disabled', async () => {
    (prisma.expense.findMany as jest.Mock).mockResolvedValue([candidate(DISABLED)]);

    const [result] = await expenseService.findSimilarExpenses(USER_ID, 'padel');

    expect(result).toEqual({ expenseId: 5, title: 'Padel', amount: 10, labelId: 3, themeId: 4, splitWithIds: [USER_ID] });
    expect(result).not.toHaveProperty('categoryId');
    expect(result).not.toHaveProperty('category');
  });

  it('should never suggest a disabled category from history', async () => {
    const suggestion = await expenseService.suggestCategoryForTitle(USER_ID, 'xyz', [match()]);

    expect(suggestion).toBeNull();
    const where = (prisma.category.findMany as jest.Mock).mock.calls[0]?.[0].where;
    expect(where?.isActive ?? true).toBe(true);
  });

  it('should return the public category object with a history suggestion', async () => {
    (prisma.category.findMany as jest.Mock).mockResolvedValue([FOOD]);

    const suggestion = await expenseService.suggestCategoryForTitle(USER_ID, 'xyz', [match(FOOD.id)]);

    expect(suggestion).toEqual({ categoryId: FOOD.id, code: 'FOOD', source: 'history', category: FOOD });
    expect((prisma.category.findMany as jest.Mock).mock.calls[0][0].select).toEqual(CATEGORY_PUBLIC_SELECT);
  });

  it('should return the public category object with a keyword suggestion', async () => {
    (prisma.category.findFirst as jest.Mock).mockResolvedValue(FOOD);

    const suggestion = await expenseService.suggestCategoryForTitle(USER_ID, 'dinner', []);

    expect(suggestion).toEqual({ categoryId: FOOD.id, code: 'FOOD', source: 'keyword', category: FOOD });
    expect((prisma.category.findFirst as jest.Mock).mock.calls[0][0].select).toEqual(CATEGORY_PUBLIC_SELECT);
  });
});
