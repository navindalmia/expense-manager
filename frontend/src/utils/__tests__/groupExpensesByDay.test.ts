import { describe, it, expect } from 'vitest';
import { compareExpensesNewestFirst, groupExpensesByDay, formatDayHeader, localDayKey } from '../groupExpensesByDay';
import type { Expense } from '../../services/expenseService';

const ex = (id: number, expenseDate: string): Expense => ({ id, expenseDate } as unknown as Expense);

describe('groupExpensesByDay', () => {
  it('should group expenses on the same local day into one section', () => {
    const s = groupExpensesByDay([ex(2, '2026-12-12T15:00:00'), ex(1, '2026-12-12T09:00:00')], 'en');
    expect(s).toHaveLength(1);
    expect(s[0].data.map((e) => e.id)).toEqual([2, 1]);
  });

  it('should split expenses on different days into separate sections', () => {
    const s = groupExpensesByDay([ex(2, '2026-12-12T10:00:00'), ex(1, '2026-12-11T10:00:00')], 'en');
    expect(s.map((x) => x.key)).toEqual(['2026-12-12', '2026-12-11']);
  });

  it('should preserve the incoming newest-first order of sections and items', () => {
    const s = groupExpensesByDay(
      [ex(4, '2026-12-12T10:00:00'), ex(3, '2026-12-12T08:00:00'), ex(2, '2026-12-10T10:00:00'), ex(1, '2026-12-01T10:00:00')],
      'en',
    );
    expect(s.map((x) => x.data.map((e) => e.id))).toEqual([[4, 3], [2], [1]]);
  });

  it('should split 23:59 and 00:01 local times into different days', () => {
    const s = groupExpensesByDay([ex(2, '2026-12-12T00:01:00'), ex(1, '2026-12-11T23:59:00')], 'en');
    expect(s).toHaveLength(2);
  });

  it('should key by local calendar day', () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('should format the header as day, short month and year in English', () => {
    expect(formatDayHeader(new Date(2026, 11, 12), 'en')).toBe('12 Dec 2026');
  });

  it('should format the header in French when the locale is French', () => {
    expect(formatDayHeader(new Date(2026, 11, 12), 'fr')).toMatch(/^12 déc\.? 2026$/);
  });

  it('should title today with the plain date, not a relative label', () => {
    const now = new Date();
    expect(groupExpensesByDay([ex(1, now.toISOString())], 'en')[0].title).toBe(formatDayHeader(now, 'en'));
  });

  it('should keep a date-only value on its written day', () => {
    expect(groupExpensesByDay([ex(1, '2026-12-12')], 'en')[0].title).toBe('12 Dec 2026');
  });

  it('should keep a midnight-UTC value on its written day', () => {
    expect(groupExpensesByDay([ex(1, '2026-12-12T00:00:00.000Z')], 'en')[0].key).toBe('2026-12-12');
  });

  it('should put an invalid date in an unknown section instead of crashing', () => {
    const s = groupExpensesByDay([ex(1, 'not-a-date'), ex(2, '')], 'en');
    expect(s).toHaveLength(1);
    expect(s[0].data.map((e) => e.id)).toEqual([1, 2]);
  });

  it('should return no sections for an empty list', () => {
    expect(groupExpensesByDay([], 'en')).toEqual([]);
  });
});

describe('compareExpensesNewestFirst', () => {
  it('should yield strictly descending section keys for mixed date-only and instant values', () => {
    const list = [
      ex(1, '2026-12-04'),
      ex(2, '2026-12-05T00:00:00.000Z'),
      ex(3, '2026-12-04T23:30:00'),
      ex(4, '2026-12-05T02:00:00'),
      ex(5, '2026-12-03T12:00:00'),
    ].sort(compareExpensesNewestFirst);
    const keys = groupExpensesByDay(list, 'en').map((s) => s.key);
    expect(keys.length).toBeGreaterThan(1);
    for (let i = 1; i < keys.length; i++) expect(keys[i - 1] > keys[i]).toBe(true);
  });

  it('should break same-day ties by id descending and put invalid dates last', () => {
    const list = [ex(1, 'bad'), ex(2, '2026-12-04'), ex(3, '2026-12-04')].sort(compareExpensesNewestFirst);
    expect(list.map((e) => e.id)).toEqual([3, 2, 1]);
  });
});
