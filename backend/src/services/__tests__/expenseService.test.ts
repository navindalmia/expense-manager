/**
 * Expense Service Tests
 * 
 * Validates business logic for expense creation, retrieval, and deletion
 * Security: Tests user isolation, validation, and authorization
 */

import * as expenseService from '../expenseService';
import prisma from '../../lib/prisma';
import { Currency, SplitType } from '@prisma/client';
import { AppError } from '../../errors/AppError';
import { accessibleGroupWhere } from '../groupGuards';
import { SAFE_USER_SELECT } from '../../lib/safeUserSelect';
import { CATEGORY_PUBLIC_SELECT } from '../categoryService';

jest.mock('../../lib/prisma');
jest.mock('../../utils/cleanData', () => ({
  cleanData: (data: any) => data,
}));

describe('ExpenseService', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    // Mock group with members for tests
    (prisma.group.findUnique as jest.Mock).mockResolvedValue({
      id: 1,
      name: 'Test Group',
      createdById: 1,
      isActive: true,
      members: [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
        { id: 3, name: 'Charlie' },
        { id: 5, name: 'Eve' },
      ],
    });

    // createExpense verifies category and currency exist before writing
    (prisma.category.findUnique as jest.Mock).mockImplementation(
      ({ where }: { where: { id: number } }) =>
        Promise.resolve({ id: where.id, code: 'FOOD', label: 'Food', userId: null, isActive: true })
    );
    (prisma.currency.findUnique as jest.Mock).mockImplementation(
      ({ where }: { where: { code: string } }) =>
        Promise.resolve({ id: 1, code: where.code, label: where.code })
    );

    // deleteExpense re-fetches the expense to authorize before deleting
    (prisma.expense.findUnique as jest.Mock).mockResolvedValue({
      id: 1,
      group: {
        id: 1,
        isActive: true,
        createdById: 1,
        members: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 5 }],
      },
    });

    // labelId validation (createExpense/updateExpense) resolves to a
    // visible label by default; individual tests override for the
    // not-visible case.
    (prisma.label.findUnique as jest.Mock).mockImplementation(
      ({ where }: { where: { id: number } }) =>
        Promise.resolve({ id: where.id, name: 'Liverpool', userId: 1 })
    );

    // themeId validation resolves to a visible theme by default.
    (prisma.theme.findUnique as jest.Mock).mockImplementation(
      ({ where }: { where: { id: number } }) =>
        Promise.resolve({ id: where.id, name: 'Holiday', userId: 1 })
    );
  });

  // TODO: Update all createExpense tests to include groupId parameter
  describe.skip('createExpense', () => {
    it('should fetch expenses with relationships included', async () => {
      const mockExpenses = [
        { id: 1, title: 'Dinner', amount: 50, currency: 'GBP' },
        { id: 2, title: 'Movie', amount: 20, currency: 'GBP' },
      ];

      (prisma.expense.findMany as jest.Mock).mockResolvedValue(mockExpenses);

      const result = await expenseService.getAllExpenses(1);

      // ✅ TEST: Service returns data from database
      expect(result).toEqual(mockExpenses);
      
      // ✅ TEST: Service called findMany with correct include structure
      expect(prisma.expense.findMany).toHaveBeenCalledWith({
        where: { group: accessibleGroupWhere(1) },
        include: {
          paidBy: { select: SAFE_USER_SELECT },
          category: { select: CATEGORY_PUBLIC_SELECT },
          splitWith: { select: SAFE_USER_SELECT },
        },
      });
    });

    it('should handle empty expense list', async () => {
      (prisma.expense.findMany as jest.Mock).mockResolvedValue([]);

      const result = await expenseService.getAllExpenses(1);

      expect(result).toEqual([]);
      expect(prisma.expense.findMany).toHaveBeenCalled();
    });
  });

  describe('createExpense', () => {
    it('rejects a splitWithIds entry who is not a member of the group (regression: peer-session review found this unvalidated, unlike paidById)', async () => {
      await expect(
        expenseService.createExpense({
          title: 'Group Dinner',
          amount: 120,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          splitWithIds: [1, 999], // 999 is not in the mocked group's members
          splitType: 'EQUAL',
          expenseDate: new Date().toISOString(),
        })
      ).rejects.toThrow('EXPENSE.SPLIT_MEMBER_NOT_IN_GROUP');
      expect(prisma.expense.create).not.toHaveBeenCalled();
    });

    it('should calculate equal split amounts correctly (120 ÷ 2 split members = 60 each; payer is optional in the split)', async () => {
      const mockCreatedExpense = {
        id: 1,
        title: 'Group Dinner',
        amount: 120,
      };

      (prisma.expense.create as jest.Mock).mockResolvedValue(mockCreatedExpense);

      await expenseService.createExpense({
        title: 'Group Dinner',
        amount: 120,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        splitWithIds: [1, 2],
        splitType: 'EQUAL',
        expenseDate: new Date().toISOString(),
      });

      // ✅ TEST: Service divides only among splitWithIds (payer is optional in the split)
      expect(prisma.expense.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amount: 120,
            splitAmount: [60, 60], // 120 / 2 split members
            splitType: 'EQUAL',
          }),
        })
      );
    });

    it('should calculate equal split for 3 split members (90 ÷ 3 = 30 each; payer is optional in the split)', async () => {
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.createExpense({
        title: 'Dinner',
        amount: 90,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        splitWithIds: [1, 2, 3],
        splitType: 'EQUAL',
        expenseDate: new Date().toISOString(),
      });

      // ✅ TEST: Verified calculation: 90 ÷ 3 split members = 30
      expect(prisma.expense.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            splitAmount: [30, 30, 30],
          }),
        })
      );
    });

    it('should split 100 three ways summing to exactly 100, not 99.99 (regression: naive (amount/N).toFixed(2) loses a cent)', async () => {
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.createExpense({
        title: 'Dinner',
        amount: 100,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        splitWithIds: [1, 2, 3],
        splitType: 'EQUAL',
        expenseDate: new Date().toISOString(),
      });

      const callArgs = (prisma.expense.create as jest.Mock).mock.calls[0][0];
      const splitAmount: number[] = callArgs.data.splitAmount;
      expect(splitAmount.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 2);
      expect(splitAmount).toEqual([33.34, 33.33, 33.33]);
    });

    it('should convert percentages to amounts (30% of 100 = 30, 70% = 70)', async () => {
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.createExpense({
        title: 'Dinner',
        amount: 100,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        splitWithIds: [1, 2],
        splitType: 'PERCENTAGE',
        splitPercentage: [30, 70], // 30% and 70%
        expenseDate: new Date().toISOString(),
      });

      // ✅ TEST: Service converted percentages to amounts
      expect(prisma.expense.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amount: 100,
            splitAmount: [30, 70], // Calculated from [30%, 70%]
            splitType: 'PERCENTAGE',
            splitPercentage: [30, 70],
          }),
        })
      );
    });

    it('should convert percentages to amounts summing to exactly amount (regression: naive independent rounding drifted by several cents)', async () => {
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      // Naive parseFloat(((p/100)*amount).toFixed(2)) per percentage gives
      // 33.31/33.30/33.30 = 99.91, drifting 7 cents from amount=99.98.
      await expenseService.createExpense({
        title: 'Dinner',
        amount: 99.98,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        splitWithIds: [1, 2, 3],
        splitType: 'PERCENTAGE',
        splitPercentage: [33.34, 33.33, 33.33],
        expenseDate: new Date().toISOString(),
      });

      const callArgs = (prisma.expense.create as jest.Mock).mock.calls[0][0];
      const splitAmount: number[] = callArgs.data.splitAmount;
      expect(splitAmount.reduce((a, b) => a + b, 0)).toBeCloseTo(99.98, 2);
      expect(splitAmount).toEqual([33.33, 33.33, 33.32]);
    });

    it('should convert percentages correctly with decimals (25% of 100 = 25, 75% = 75)', async () => {
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.createExpense({
        title: 'Dinner',
        amount: 100,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        splitWithIds: [1, 2],
        splitType: 'PERCENTAGE',
        splitPercentage: [25, 75],
        expenseDate: new Date().toISOString(),
      });

      expect(prisma.expense.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            splitAmount: [25, 75],
          }),
        })
      );
    });

    it('should accept AMOUNT split type with valid amounts', async () => {
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.createExpense({
        title: 'Dinner',
        amount: 100,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        splitWithIds: [1, 2],
        splitType: 'AMOUNT',
        splitAmount: [40, 60], // Sum = 100 ✅
        expenseDate: new Date().toISOString(),
      });

      // ✅ TEST: No error thrown, Prisma.create called
      expect(prisma.expense.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amount: 100,
            splitAmount: [40, 60],
            splitType: 'AMOUNT',
          }),
        })
      );
    });

    it('should THROW AppError if AMOUNT split sum does not match total (80 ≠ 100)', async () => {
      // ✅ TEST: Error thrown BEFORE Prisma.create called
      await expect(
        expenseService.createExpense({
          title: 'Dinner',
          amount: 100,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          splitWithIds: [1, 2],
          splitType: 'AMOUNT',
          splitAmount: [40, 40], // Sum = 80, but total = 100 ❌
          expenseDate: new Date().toISOString(),
        })
      ).rejects.toThrow(AppError);

      // ✅ Verify Prisma was NOT called (error caught before DB)
      expect(prisma.expense.create).not.toHaveBeenCalled();
    });

    it('should THROW AppError if AMOUNT split sum exceeds total (120 > 100)', async () => {
      await expect(
        expenseService.createExpense({
          title: 'Dinner',
          amount: 100,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          splitWithIds: [1, 2],
          splitType: 'AMOUNT',
          splitAmount: [60, 60], // Sum = 120, but total = 100 ❌
          expenseDate: new Date().toISOString(),
        })
      ).rejects.toThrow(AppError);

      expect(prisma.expense.create).not.toHaveBeenCalled();
    });

    it('should THROW AppError if percentages do not sum to 100 (90 < 100)', async () => {
      // ✅ TEST: Error thrown for invalid percentages
      await expect(
        expenseService.createExpense({
          title: 'Dinner',
          amount: 100,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          splitWithIds: [1, 2],
          splitType: 'PERCENTAGE',
          splitPercentage: [50, 40], // Sum = 90 ❌
          expenseDate: new Date().toISOString(),
        })
      ).rejects.toThrow(AppError);

      // ✅ Verify Prisma was NOT called
      expect(prisma.expense.create).not.toHaveBeenCalled();
    });

    it('should THROW AppError if percentages exceed 100 (110 > 100)', async () => {
      await expect(
        expenseService.createExpense({
          title: 'Dinner',
          amount: 100,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          splitWithIds: [1, 2],
          splitType: 'PERCENTAGE',
          splitPercentage: [60, 60], // Sum = 120 ❌
          expenseDate: new Date().toISOString(),
        })
      ).rejects.toThrow(AppError);

      expect(prisma.expense.create).not.toHaveBeenCalled();
    });

    it('should THROW AppError for a negative percentage even when the sum is exactly 100 (regression: [150, -50] sums to 100 but is financially nonsensical)', async () => {
      await expect(
        expenseService.createExpense({
          title: 'Dinner',
          amount: 100,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          splitWithIds: [1, 2],
          splitType: 'PERCENTAGE',
          splitPercentage: [150, -50], // Sum = 100 but member 2 is negative
          expenseDate: new Date().toISOString(),
        })
      ).rejects.toThrow(AppError);

      expect(prisma.expense.create).not.toHaveBeenCalled();
    });

    it('should THROW AppError for a negative AMOUNT split value even when the sum matches the total', async () => {
      await expect(
        expenseService.createExpense({
          title: 'Dinner',
          amount: 100,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          splitWithIds: [1, 2],
          splitType: 'AMOUNT',
          splitAmount: [150, -50], // Sum = 100 but member 2 is negative
          expenseDate: new Date().toISOString(),
        })
      ).rejects.toThrow(AppError);

      expect(prisma.expense.create).not.toHaveBeenCalled();
    });

    it('should include all expense data in Prisma.create call', async () => {
      const expenseDate = new Date().toISOString();
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.createExpense({
        title: 'Concert Tickets',
        amount: 200,
        currency: 'USD',
        paidById: 5,
        categoryId: 3,
        groupId: 1,
        splitWithIds: [1, 2],
        splitType: 'EQUAL',
        notes: 'Concert with friends',
        expenseDate,
      });

      // ✅ TEST: All fields passed correctly to Prisma (uses connect for relationships)
      const callArgs = (prisma.expense.create as jest.Mock).mock.calls[0][0];
      expect(callArgs.data).toEqual(
        expect.objectContaining({
          title: 'Concert Tickets',
          amount: 200,
          splitType: 'EQUAL',
          splitAmount: [100, 100], // 200 / 2 split members
          notes: 'Concert with friends',
        })
      );
      // Verify relationship connections (currency/category/group are relation
      // connects, not string/id fields, since the schema moved to FK relations)
      expect(callArgs.data.currency).toEqual({ connect: { id: 1 } });
      expect(callArgs.data.group).toEqual({ connect: { id: 1 } });
      expect(callArgs.data.paidBy).toEqual({ connect: { id: 5 } });
      expect(callArgs.data.category).toEqual({ connect: { id: 3 } });
    });

    it('persists a valid, visible labelId', async () => {
      (prisma.label.findUnique as jest.Mock).mockResolvedValue({ id: 7, userId: 1, isActive: true });
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.createExpense({
        title: 'Fuel',
        amount: 50,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        labelId: 7,
        expenseDate: new Date().toISOString(),
      });

      const callArgs = (prisma.expense.create as jest.Mock).mock.calls[0][0];
      expect(callArgs.data.label).toEqual({ connect: { id: 7 } });
    });

    it('throws AppError when labelId is invalid or not visible to the caller', async () => {
      (prisma.label.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(
        expenseService.createExpense({
          title: 'Fuel',
          amount: 50,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          labelId: 999,
          expenseDate: new Date().toISOString(),
        })
      ).rejects.toThrow('LABEL.NOT_FOUND');
      expect(prisma.expense.create).not.toHaveBeenCalled();
    });

    it('persists a valid, visible themeId', async () => {
      (prisma.theme.findUnique as jest.Mock).mockResolvedValue({ id: 4, userId: 1, isActive: true });
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.createExpense({
        title: 'Fuel',
        amount: 50,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        themeId: 4,
        expenseDate: new Date().toISOString(),
      });

      const callArgs = (prisma.expense.create as jest.Mock).mock.calls[0][0];
      expect(callArgs.data.theme).toEqual({ connect: { id: 4 } });
    });

    it('leaves theme unset when no themeId is given', async () => {
      (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.createExpense({
        title: 'Fuel',
        amount: 50,
        paidById: 1,
        categoryId: 1,
        groupId: 1,
        expenseDate: new Date().toISOString(),
      });

      const callArgs = (prisma.expense.create as jest.Mock).mock.calls[0][0];
      expect(callArgs.data.theme).toBeUndefined();
    });

    it('throws AppError when themeId is not visible to the caller', async () => {
      (prisma.theme.findUnique as jest.Mock).mockResolvedValue({ id: 4, userId: 99 });

      await expect(
        expenseService.createExpense({
          title: 'Fuel',
          amount: 50,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          themeId: 4,
          expenseDate: new Date().toISOString(),
        })
      ).rejects.toThrow('THEME.NOT_FOUND');
      expect(prisma.expense.create).not.toHaveBeenCalled();
    });

    describe('category suggestion audit (U6, R8, KTD10)', () => {
      it('writes a CategorySuggestionAudit row when suggestedCategoryId differs from the final categoryId (an override)', async () => {
        (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 42 });

        await expenseService.createExpense({
          title: 'Fuel',
          amount: 50,
          paidById: 1,
          categoryId: 2, // final choice
          groupId: 1,
          expenseDate: new Date().toISOString(),
          suggestedCategoryId: 1, // dictionary suggested something else
        });

        expect(prisma.categorySuggestionAudit.create).toHaveBeenCalledWith({
          data: {
            expenseId: 42,
            suggestedCategoryId: 1,
            acceptedCategoryId: 2,
            titleText: 'Fuel',
          },
        });
      });

      it('still writes the audit row when suggestedCategoryId equals the final categoryId (accepted, not overridden)', async () => {
        (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 43 });

        await expenseService.createExpense({
          title: 'Fuel',
          amount: 50,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          expenseDate: new Date().toISOString(),
          suggestedCategoryId: 1,
        });

        expect(prisma.categorySuggestionAudit.create).toHaveBeenCalledWith({
          data: {
            expenseId: 43,
            suggestedCategoryId: 1,
            acceptedCategoryId: 1,
            titleText: 'Fuel',
          },
        });
      });

      it('writes no audit row at all when suggestedCategoryId is absent (autocomplete matched, R8 never fired)', async () => {
        (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 44 });

        await expenseService.createExpense({
          title: 'Fuel',
          amount: 50,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          expenseDate: new Date().toISOString(),
        });

        expect(prisma.categorySuggestionAudit.create).not.toHaveBeenCalled();
      });

      it('still persists the expense when the audit write fails (best-effort/non-blocking, not save-blocking)', async () => {
        (prisma.expense.create as jest.Mock).mockResolvedValue({ id: 45 });
        (prisma.categorySuggestionAudit.create as jest.Mock).mockRejectedValue(
          new Error('FK constraint: suggestedCategoryId not visible to user')
        );
        const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

        const expense = await expenseService.createExpense({
          title: 'Fuel',
          amount: 50,
          paidById: 1,
          categoryId: 1,
          groupId: 1,
          expenseDate: new Date().toISOString(),
          suggestedCategoryId: 999,
        });

        expect(expense).toEqual({ id: 45 });
        consoleErrorSpy.mockRestore();
      });
    });
  });

  describe('updateExpense', () => {
    const mockExistingExpense = {
      id: 1,
      amount: 100,
      splitType: SplitType.EQUAL,
      splitAmount: [33.33, 33.33, 33.33],
      splitPercentage: [],
      group: {
        id: 1,
        isActive: true,
        createdById: 1,
        members: [{ id: 1 }, { id: 2 }, { id: 3 }],
      },
      splitWith: [{ id: 1 }, { id: 2 }, { id: 3 }],
    };

    beforeEach(() => {
      (prisma.expense.findUnique as jest.Mock).mockResolvedValue(mockExistingExpense);
      (prisma.expense.update as jest.Mock).mockResolvedValue({ id: 1 });
    });

    it('rejects mismatched AMOUNT shares on update with the same 400 key and code createExpense uses', async () => {
      (prisma.expense.findUnique as jest.Mock).mockResolvedValue({
        ...mockExistingExpense,
        splitType: SplitType.AMOUNT,
        splitAmount: [50, 50],
        splitWith: [{ id: 1 }, { id: 2 }],
      });

      await expect(expenseService.updateExpense(1, 1, { splitAmount: [60, 30] })).rejects.toMatchObject({
        statusCode: 400,
        code: 'EXPENSE_SPLIT_INVALID',
        messageKey: 'EXPENSE.SPLIT_SUM_MISMATCH',
      });
      expect(prisma.expense.update).not.toHaveBeenCalled();
    });

    it('persists the recalculated splitAmount when only the total amount changes (regression: was silently dropped, leaving a stale split in the DB)', async () => {
      await expenseService.updateExpense(1, 1, { amount: 120 });

      const callArgs = (prisma.expense.update as jest.Mock).mock.calls[0][0];
      const splitAmount: number[] = callArgs.data.splitAmount;
      expect(splitAmount).toBeDefined();
      expect(splitAmount.reduce((a, b) => a + b, 0)).toBeCloseTo(120, 2);
    });

    it('persists the recalculated splitAmount when only splitPercentage changes (regression: was a silent no-op)', async () => {
      const percentageExpense = {
        ...mockExistingExpense,
        splitType: SplitType.PERCENTAGE,
        splitAmount: [50, 50],
        splitPercentage: [50, 50],
        splitWith: [{ id: 1 }, { id: 2 }],
      };
      (prisma.expense.findUnique as jest.Mock).mockResolvedValue(percentageExpense);

      await expenseService.updateExpense(1, 1, { splitPercentage: [70, 30] });

      const callArgs = (prisma.expense.update as jest.Mock).mock.calls[0][0];
      expect(callArgs.data.splitPercentage).toEqual([70, 30]);
      expect(callArgs.data.splitAmount).toEqual([70, 30]);
    });

    it('splits 100 three ways summing to exactly 100 on an EQUAL-type update, not 99.99', async () => {
      const threeWayExpense = { ...mockExistingExpense, amount: 100 };
      (prisma.expense.findUnique as jest.Mock).mockResolvedValue(threeWayExpense);

      await expenseService.updateExpense(1, 1, { amount: 100 });

      const callArgs = (prisma.expense.update as jest.Mock).mock.calls[0][0];
      const splitAmount: number[] = callArgs.data.splitAmount;
      expect(splitAmount.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 2);
      expect(splitAmount).toEqual([33.34, 33.33, 33.33]);
    });

    it('converts percentages to amounts summing to exactly finalAmount on a PERCENTAGE-type update (regression: naive independent rounding drifted)', async () => {
      const percentageExpense = {
        ...mockExistingExpense,
        splitType: SplitType.PERCENTAGE,
        splitAmount: [50, 50],
        splitPercentage: [50, 50],
        splitWith: [{ id: 1 }, { id: 2 }, { id: 3 }],
      };
      (prisma.expense.findUnique as jest.Mock).mockResolvedValue(percentageExpense);

      await expenseService.updateExpense(1, 1, {
        amount: 99.98,
        splitPercentage: [33.34, 33.33, 33.33],
      });

      const callArgs = (prisma.expense.update as jest.Mock).mock.calls[0][0];
      const splitAmount: number[] = callArgs.data.splitAmount;
      expect(splitAmount.reduce((a, b) => a + b, 0)).toBeCloseTo(99.98, 2);
      expect(splitAmount).toEqual([33.33, 33.33, 33.32]);
    });

    it('throws for a negative percentage even when the sum is exactly 100 (regression: [150, -50] sums to 100 but is financially nonsensical)', async () => {
      const percentageExpense = {
        ...mockExistingExpense,
        splitType: SplitType.PERCENTAGE,
        splitAmount: [50, 50],
        splitPercentage: [50, 50],
        splitWith: [{ id: 1 }, { id: 2 }],
      };
      (prisma.expense.findUnique as jest.Mock).mockResolvedValue(percentageExpense);

      await expect(
        expenseService.updateExpense(1, 1, { splitPercentage: [150, -50] })
      ).rejects.toThrow(AppError);

      expect(prisma.expense.update).not.toHaveBeenCalled();
    });

    it('throws for a negative AMOUNT split value even when the sum matches the total', async () => {
      const amountExpense = {
        ...mockExistingExpense,
        splitType: SplitType.AMOUNT,
        splitAmount: [50, 50],
        splitWith: [{ id: 1 }, { id: 2 }],
      };
      (prisma.expense.findUnique as jest.Mock).mockResolvedValue(amountExpense);

      await expect(
        expenseService.updateExpense(1, 1, { splitAmount: [150, -50] })
      ).rejects.toThrow(AppError);

      expect(prisma.expense.update).not.toHaveBeenCalled();
    });

    it('persists a valid, visible labelId', async () => {
      (prisma.label.findUnique as jest.Mock).mockResolvedValue({ id: 7, userId: 1, isActive: true });

      await expenseService.updateExpense(1, 1, { labelId: 7 });

      const callArgs = (prisma.expense.update as jest.Mock).mock.calls[0][0];
      expect(callArgs.data.label).toEqual({ connect: { id: 7 } });
    });

    it('persists a valid, visible themeId', async () => {
      (prisma.theme.findUnique as jest.Mock).mockResolvedValue({ id: 4, userId: 1, isActive: true });
      await expenseService.updateExpense(1, 1, { themeId: 4 });

      const callArgs = (prisma.expense.update as jest.Mock).mock.calls[0][0];
      expect(callArgs.data.theme).toEqual({ connect: { id: 4 } });
    });

    it('throws AppError when themeId is not visible to the requestor', async () => {
      (prisma.theme.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(expenseService.updateExpense(1, 1, { themeId: 999 })).rejects.toThrow('THEME.NOT_FOUND');
      expect(prisma.expense.update).not.toHaveBeenCalled();
    });

    it('throws AppError when labelId is invalid or not visible to the requestor', async () => {
      (prisma.label.findUnique as jest.Mock).mockResolvedValue(null);

      await expect(expenseService.updateExpense(1, 1, { labelId: 999 })).rejects.toThrow('LABEL.NOT_FOUND');
      expect(prisma.expense.update).not.toHaveBeenCalled();
    });
  });

  describe('deleteExpense', () => {
    it('should delete expense with correct ID', async () => {
      (prisma.expense.delete as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.deleteExpense(1, 1);

      // ✅ TEST: Prisma.delete called with correct where clause
      expect(prisma.expense.delete).toHaveBeenCalledWith({
        where: { id: 1 },
      });
    });

    it('should delete expense with ID 99', async () => {
      (prisma.expense.delete as jest.Mock).mockResolvedValue({ id: 99 });

      await expenseService.deleteExpense(99, 1);

      // ✅ TEST: Prisma called with correct ID
      expect(prisma.expense.delete).toHaveBeenCalledWith({
        where: { id: 99 },
      });
    });

    it('should call delete only once per request', async () => {
      (prisma.expense.delete as jest.Mock).mockResolvedValue({ id: 1 });

      await expenseService.deleteExpense(1, 1);

      // ✅ TEST: Ensure no duplicate deletes
      expect(prisma.expense.delete).toHaveBeenCalledTimes(1);
    });
  });

  describe('findSimilarExpenses', () => {
    beforeEach(() => {
      (prisma.group.findMany as jest.Mock).mockResolvedValue([{ id: 1 }, { id: 2 }]);
    });

    it('should return a match from a different group than the one currently being edited (AE2 -- global search)', async () => {
      (prisma.expense.findMany as jest.Mock).mockResolvedValue([
        {
          id: 10,
          title: 'Fuel',
          amount: 45,
          categoryId: 3,
          category: { isActive: true },
          groupId: 2, // a different group than "the one currently being edited"
          splitWith: [{ id: 1 }, { id: 2 }],
        },
      ]);

      const matches = await expenseService.findSimilarExpenses(1, 'Fuel');

      expect(matches).toEqual([
        { expenseId: 10, title: 'Fuel', amount: 45, categoryId: 3, category: { isActive: true }, splitWithIds: [1, 2] },
      ]);
    });

    it('should never return an expense from a group the requesting user is not a member of, even with an identical title', async () => {
      // findMany is scoped by the accessibleGroupIds where clause, so a
      // group the user isn't in never appears in the candidate set.
      (prisma.expense.findMany as jest.Mock).mockResolvedValue([]);

      const matches = await expenseService.findSimilarExpenses(1, 'Fuel');

      expect(prisma.expense.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { groupId: { in: [1, 2] }, category: { OR: [{ userId: null }, { userId: 1 }] } } })
      );
      expect(matches).toEqual([]);
    });

    it("should return an empty array without querying expenses when the user has no accessible groups", async () => {
      (prisma.group.findMany as jest.Mock).mockResolvedValue([]);

      const matches = await expenseService.findSimilarExpenses(1, 'Fuel');

      expect(matches).toEqual([]);
      expect(prisma.expense.findMany).not.toHaveBeenCalled();
    });

    it('should return a prefill payload matching the source expense exactly, with no expenseDate field', async () => {
      (prisma.expense.findMany as jest.Mock).mockResolvedValue([
        {
          id: 10,
          title: 'Fuel',
          amount: 45.5,
          categoryId: 3,
          category: { isActive: true },
          expenseDate: new Date('2026-01-01'),
          splitWith: [{ id: 1 }, { id: 5 }],
        },
      ]);

      const [match] = await expenseService.findSimilarExpenses(1, 'Fuel');

      expect(match).toEqual({
        expenseId: 10,
        title: 'Fuel',
        amount: 45.5,
        categoryId: 3,
        category: { isActive: true },
        splitWithIds: [1, 5],
      });
      expect(match).not.toHaveProperty('expenseDate');
    });
  });

  describe('suggestCategoryForTitle', () => {
    it('resolves a dictionary match to a category id visible to the user', async () => {
      (prisma.category.findFirst as jest.Mock).mockResolvedValue({ id: 3, code: 'TRAVEL' });

      const suggestion = await expenseService.suggestCategoryForTitle(1, 'Gas station fill-up');

      expect(suggestion).toEqual({
        categoryId: 3, code: 'TRAVEL', source: 'keyword', category: { id: 3, code: 'TRAVEL' },
      });
      expect(prisma.category.findFirst).toHaveBeenCalledWith({
        where: { code: 'TRAVEL', isActive: true, OR: [{ userId: null }, { userId: 1 }] },
        select: CATEGORY_PUBLIC_SELECT,
      });
    });

    describe('history-based suggestion', () => {
      const match = (expenseId: number, categoryId: number) => ({
        expenseId, title: 'Dinner out', amount: 10, categoryId, splitWithIds: [],
      });

      it('suggests the most-used category among matches, beating the dictionary', async () => {
        (prisma.category.findMany as jest.Mock).mockResolvedValue([
          { id: 7, code: 'OTHER' },
          { id: 8, code: 'ENTERTAINMENT' },
        ]);

        const suggestion = await expenseService.suggestCategoryForTitle(1, 'dinner', [
          match(1, 8), match(2, 7), match(3, 7),
        ]);

        expect(suggestion).toEqual({
          categoryId: 7, code: 'OTHER', source: 'history', category: { id: 7, code: 'OTHER' },
        });
        expect(prisma.category.findFirst).not.toHaveBeenCalled();
      });

      it('breaks ties in favour of the best-ranked (first) match', async () => {
        (prisma.category.findMany as jest.Mock).mockResolvedValue([
          { id: 7, code: 'OTHER' },
          { id: 8, code: 'ENTERTAINMENT' },
        ]);

        const suggestion = await expenseService.suggestCategoryForTitle(1, 'dinner', [match(1, 8), match(2, 7)]);

        expect(suggestion?.categoryId).toBe(8);
      });

      it('ignores history categories the user cannot select and falls back to the dictionary', async () => {
        (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
        (prisma.category.findFirst as jest.Mock).mockResolvedValue({ id: 2, code: 'FOOD' });

        const suggestion = await expenseService.suggestCategoryForTitle(1, 'dinners', [match(1, 9)]);

        expect(suggestion).toEqual({
          categoryId: 2, code: 'FOOD', source: 'keyword', category: { id: 2, code: 'FOOD' },
        });
      });
    });

    it('returns null when the title has no dictionary keyword', async () => {
      const suggestion = await expenseService.suggestCategoryForTitle(1, 'Unrelated title xyz');

      expect(suggestion).toBeNull();
      expect(prisma.category.findFirst).not.toHaveBeenCalled();
    });

    it('returns null when the matched category code is not visible to this user', async () => {
      (prisma.category.findFirst as jest.Mock).mockResolvedValue(null);

      const suggestion = await expenseService.suggestCategoryForTitle(1, 'Gas station fill-up');

      expect(suggestion).toBeNull();
    });

    it('wraps a Prisma failure in AppError with an i18n key, not a raw error (regression: peer-session review found no try/catch here, unlike every sibling function in this file)', async () => {
      (prisma.category.findFirst as jest.Mock).mockRejectedValue(new Error('connection lost'));

      await expect(expenseService.suggestCategoryForTitle(1, 'Gas station fill-up')).rejects.toThrow(
        'EXPENSE.SUGGEST_CATEGORY_FAILED'
      );
    });
  });
});
