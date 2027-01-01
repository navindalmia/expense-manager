/**
 * The API accepted a split whose value count differed from its member count,
 * or which listed a member twice, leaving stored values unpaired with members.
 */
import { createExpense, updateExpense } from '../../services/expenseService';
import prisma from '../../lib/prisma';
import { SplitType } from '@prisma/client';

const db = prisma as unknown as {
  group: { findUnique: jest.Mock };
  currency: { findUnique: jest.Mock };
  expense: { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
  category: { findFirst: jest.Mock; findUnique: jest.Mock };
};

const group = { id: 5, isActive: true, createdById: 1, members: [{ id: 1 }, { id: 2 }, { id: 3 }] };
const input = { title: 'Dinner', amount: 100, groupId: 5, paidById: 1, categoryId: 2, expenseDate: '2027-01-01' };
const stored = {
  ...input, id: 9, group, splitType: 'AMOUNT',
  splitWith: [{ id: 1 }, { id: 2 }, { id: 3 }], splitAmount: [10, 20, 70], splitPercentage: [],
};
const countError = { statusCode: 400, message: 'EXPENSE.SPLIT_COUNT_MISMATCH' };
const duplicateError = { statusCode: 400, message: 'EXPENSE.SPLIT_MEMBER_DUPLICATE' };

describe('split arrays must match distinct members', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    db.group.findUnique.mockResolvedValue(group);
    db.currency.findUnique.mockResolvedValue({ id: 1 });
    db.category.findFirst.mockResolvedValue({ id: 2 });
    db.category.findUnique.mockResolvedValue({ id: 2, isActive: true, userId: null });
    db.expense.create.mockResolvedValue({ id: 9 });
    db.expense.findUnique.mockResolvedValue(stored);
    db.expense.update.mockResolvedValue(stored);
  });

  it.each([
    ['AMOUNT', { splitAmount: [50, 50] }],
    ['PERCENTAGE', { splitPercentage: [50, 50] }],
  ] as [SplitType, { splitAmount?: number[]; splitPercentage?: number[] }][])('should reject a %s create with fewer values than members', async (splitType, values) => {
    await expect(createExpense({ ...input, splitType, splitWithIds: [1, 2, 3], ...values })).rejects.toMatchObject(countError);
    expect(db.expense.create).not.toHaveBeenCalled();
  });

  it.each([
    ['AMOUNT', { splitAmount: [50, 25, 25] }],
    ['PERCENTAGE', { splitPercentage: [50, 25, 25] }],
  ] as [SplitType, { splitAmount?: number[]; splitPercentage?: number[] }][])('should reject a %s update with more values than members', async (splitType, values) => {
    await expect(updateExpense(9, 1, { splitType, splitWithIds: [1, 2], ...values })).rejects.toMatchObject(countError);
    expect(db.expense.update).not.toHaveBeenCalled();
  });

  it('should reject new member ids that no longer match the stored values', async () => {
    await expect(updateExpense(9, 1, { splitWithIds: [1, 2] })).rejects.toMatchObject(countError);
    expect(db.expense.update).not.toHaveBeenCalled();
  });

  it('should reject a duplicate member when creating', async () => {
    await expect(createExpense({ ...input, splitWithIds: [1, 2, 2] })).rejects.toMatchObject(duplicateError);
    expect(db.expense.create).not.toHaveBeenCalled();
  });

  it('should reject a duplicate member when updating', async () => {
    await expect(updateExpense(9, 1, { splitType: 'EQUAL', splitWithIds: [3, 3] })).rejects.toMatchObject(duplicateError);
    expect(db.expense.update).not.toHaveBeenCalled();
  });

  it('should accept an amount-only update of an equal split', async () => {
    db.expense.findUnique.mockResolvedValue({ ...stored, splitType: 'EQUAL' });
    await updateExpense(9, 1, { amount: 90 });
    expect(db.expense.update.mock.calls[0][0].data.splitAmount).toEqual([30, 30, 30]);
  });

  it('should accept an amount-only update of a percentage split', async () => {
    db.expense.findUnique.mockResolvedValue({ ...stored, splitType: 'PERCENTAGE', splitPercentage: [10, 20, 70] });
    await updateExpense(9, 1, { amount: 200 });
    expect(db.expense.update.mock.calls[0][0].data.splitAmount).toEqual([20, 40, 140]);
  });
});
