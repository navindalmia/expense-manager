/**
 * Unequal splits were attributed to the wrong members: splitAmount /
 * splitPercentage were stored in the client's selection order while every
 * consumer pairs them by position with splitWith, which is read in id order.
 */
import { createExpense, updateExpense, getExpenseById } from '../../services/expenseService';
import prisma from '../../lib/prisma';

const db = prisma as unknown as {
  group: { findUnique: jest.Mock };
  currency: { findUnique: jest.Mock };
  expense: { create: jest.Mock; findUnique: jest.Mock; update: jest.Mock };
  category: { findFirst: jest.Mock; findUnique: jest.Mock };
};

const group = { id: 5, isActive: true, createdById: 1, members: [{ id: 1 }, { id: 2 }, { id: 3 }] };
// Selection order 3, 1, 2: member 3 owes 70, member 1 owes 10, member 2 owes 20
const splitWithIds = [3, 1, 2];
const values = [70, 10, 20];
const inIdOrder = [10, 20, 70];
const input = { title: 'Dinner', amount: 100, groupId: 5, paidById: 1, categoryId: 2, expenseDate: '2027-01-01' };
const stored = { ...input, id: 9, group, splitType: 'AMOUNT', splitWith: [{ id: 1 }, { id: 2 }, { id: 3 }], splitAmount: inIdOrder, splitPercentage: [] };

describe('split values stay paired with their member', () => {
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

  it('should store amounts in member id order when creating', async () => {
    await createExpense({ ...input, splitType: 'AMOUNT', splitWithIds, splitAmount: values });
    expect(db.expense.create.mock.calls[0][0].data.splitAmount).toEqual(inIdOrder);
  });

  it('should store percentages and derived amounts in member id order when creating', async () => {
    await createExpense({ ...input, splitType: 'PERCENTAGE', splitWithIds, splitPercentage: values });
    const { data } = db.expense.create.mock.calls[0][0];
    expect(data.splitPercentage).toEqual(inIdOrder);
    expect(data.splitAmount).toEqual(inIdOrder);
  });

  it('should store amounts in member id order when updating', async () => {
    await updateExpense(9, 1, { splitType: 'AMOUNT', splitWithIds, splitAmount: values });
    expect(db.expense.update.mock.calls[0][0].data.splitAmount).toEqual(inIdOrder);
  });

  it('should keep stored amounts paired when an update resends ids only', async () => {
    await updateExpense(9, 1, { splitWithIds });
    expect(db.expense.update.mock.calls[0][0].data.splitAmount).toEqual(inIdOrder);
  });

  it('should read split members in id order', async () => {
    await getExpenseById(9, 1);
    expect(db.expense.findUnique.mock.calls[0][0].include.splitWith.orderBy).toEqual({ id: 'asc' });
  });
});
