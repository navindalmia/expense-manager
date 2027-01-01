/**
 * Regression pack: #265. A payer included in an AMOUNT split must get their
 * own entered amount, not amount minus every split amount (always 0).
 */
import { describe, it, expect } from 'vitest';
import { calculateUserExpenseShare } from '../../utils/calculateUserExpenseShare';
import type { Expense } from '../../services/expenseService';

const expense = (memberIds: number[], splitAmount: number[]): Expense =>
  ({
    id: 1,
    amount: 100,
    paidBy: { id: 1, name: 'Host', email: 'host@test.com' },
    splitType: 'AMOUNT',
    splitWith: memberIds.map((id) => ({ id, name: `User ${id}`, email: `u${id}@test.com` })),
    splitAmount,
    splitPercentage: [],
  }) as unknown as Expense;

describe('regression #265: payer share in an AMOUNT split', () => {
  it('should give a payer who is in the split their own entered amount', () => {
    expect(calculateUserExpenseShare(expense([1, 2], [40, 60]), 1)).toBe(40);
    expect(calculateUserExpenseShare(expense([2, 1], [60, 40]), 1)).toBe(40);
    expect(calculateUserExpenseShare(expense([1, 2], [40, 60]), 2)).toBe(60);
  });

  it('should keep the remainder for a payer who is not in the split', () => {
    expect(calculateUserExpenseShare(expense([2], [100]), 1)).toBe(0);
    expect(calculateUserExpenseShare(expense([2], [70]), 1)).toBe(30);
  });
});
