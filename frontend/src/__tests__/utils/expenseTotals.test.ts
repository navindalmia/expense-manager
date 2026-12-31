import { describe, it, expect } from 'vitest';
import { cumulativeTotalsById, groupTotals } from '../../utils/expenseTotals';
import type { Expense } from '../../services/expenseService';

const exp = (id: number, amount: number, payer: number) => ({ id, amount, paidBy: { id: payer } }) as unknown as Expense;
const half = (e: Expense): number => e.amount / 2;
// Newest first, as the screen holds them.
const expenses = [exp(2, 10, 2), exp(1, 30, 1)];

describe('expense totals', () => {
  it('should accumulate from the oldest expense', () => {
    const byId = cumulativeTotalsById(expenses, 1, half);
    expect(byId.get(1)).toEqual({ share: 15, paid: 30 });
    expect(byId.get(2)).toEqual({ share: 20, paid: 30 });
  });

  it('should total the group and give the user balance', () => {
    expect(groupTotals(expenses, 1, half)).toEqual({ total: 40, personal: 20, balance: 10 });
    expect(groupTotals([], 1, half)).toEqual({ total: 0, personal: 0, balance: 0 });
  });
});
