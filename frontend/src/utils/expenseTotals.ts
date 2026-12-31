/** Totals and running totals for one user's view of a group's expenses. */
import type { Expense } from '../services/expenseService';

export interface RunningTotal {
  share: number;
  paid: number;
}

/**
 * Running share/paid totals from oldest to each expense.
 * `expenses` is newest first, as the screen lists them.
 */
export function cumulativeTotalsById(
  expenses: Expense[],
  userId: number | undefined,
  shareOf: (expense: Expense) => number,
): Map<number, RunningTotal> {
  const map = new Map<number, RunningTotal>();
  let share = 0;
  let paid = 0;
  for (const exp of [...expenses].reverse()) {
    share += shareOf(exp);
    if (exp.paidBy?.id === userId) paid += exp.amount;
    map.set(exp.id, { share, paid });
  }
  return map;
}

/**
 * Summary figures: total of all expenses, the user's own share of them, and
 * the balance (positive if the user is owed, negative if the user owes).
 */
export function groupTotals(
  expenses: Expense[],
  userId: number | undefined,
  shareOf: (expense: Expense) => number,
): { total: number; personal: number; balance: number } {
  const total = expenses.reduce((sum, exp) => sum + exp.amount, 0);
  const userPaid = expenses
    .filter((exp) => exp.paidBy?.id === userId)
    .reduce((sum, exp) => sum + exp.amount, 0);
  const personal = expenses.reduce((sum, exp) => sum + shareOf(exp), 0);

  return { total, personal, balance: userPaid - personal };
}
