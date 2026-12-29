/**
 * Regression for issue #203: the expense list sorted by raw UTC instants but
 * grouped date-only values by their written day, so in time zones behind UTC
 * the day sections could appear out of newest-first order.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { compareExpensesNewestFirst, groupExpensesByDay } from '../../utils/groupExpensesByDay';
import type { Expense } from '../../services/expenseService';

const make = (id: number, expenseDate: string): Expense => ({ id, expenseDate } as unknown as Expense);

describe('issue #203: day sections stay newest-first', () => {
  const originalTz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'America/New_York';
  });
  afterAll(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
  });

  it('should order a date-only day before an earlier-local-day instant that is later in UTC', () => {
    // 03:00Z is 22:00 on 10 Mar in New York, so it belongs to the OLDER day.
    const expenses = [make(1, '2024-03-11T03:00:00.000Z'), make(2, '2024-03-11')];
    const keys = groupExpensesByDay([...expenses].sort(compareExpensesNewestFirst)).map((s) => s.key);
    expect(keys).toEqual(['2024-03-11', '2024-03-10']);
  });
});
