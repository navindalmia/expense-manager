/**
 * Issue #214 (#4): similar-expense autofill must never apply a category the pick
 * guard would reject. A disabled own category is excluded from the candidate
 * query, and each match/suggestion carries its category so the client can label it.
 */
import * as expenseService from '../../services/expenseService';
import { CATEGORY_PUBLIC_SELECT } from '../../services/categoryService';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

const USER_ID = 1;

describe('issue #214: similar-expense suggestions and disabled categories', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.group.findMany as jest.Mock).mockResolvedValue([{ id: 7 }]);
    (prisma.expense.findMany as jest.Mock).mockResolvedValue([]);
  });

  it('should only consider expenses whose category is active and built-in or own', async () => {
    await expenseService.findSimilarExpenses(USER_ID, 'padel');

    const where = (prisma.expense.findMany as jest.Mock).mock.calls[0][0].where;
    expect(where.category).toEqual({ isActive: true, OR: [{ userId: null }, { userId: USER_ID }] });
  });

  it('should carry the category on each match so a de-dup-hidden id can still be labelled', async () => {
    (prisma.expense.findMany as jest.Mock).mockResolvedValue([
      {
        id: 5, title: 'Padel', amount: 10, categoryId: 12, labelId: null, themeId: null,
        expenseDate: new Date('2026-01-01'), splitWith: [],
        category: { id: 12, code: 'CUSTOM_PADEL', label: 'Padel', isActive: true },
      },
    ]);

    const [match] = await expenseService.findSimilarExpenses(USER_ID, 'padel');

    expect(match?.category).toEqual({ id: 12, code: 'CUSTOM_PADEL', label: 'Padel', isActive: true });
  });

  it('should request CATEGORY_PUBLIC_SELECT for the included category', async () => {
    await expenseService.findSimilarExpenses(USER_ID, 'padel');

    const args = (prisma.expense.findMany as jest.Mock).mock.calls[0][0];
    expect(args.select.category).toEqual({ select: CATEGORY_PUBLIC_SELECT });
  });
});
