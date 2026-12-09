import { describe, it, expect } from 'vitest';
import { groupExpensesByDay, formatDayHeader, localDayKey } from '../groupExpensesByDay';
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

  it('should never produce relative labels', () => {
    const today = new Date().toISOString();
    expect(groupExpensesByDay([ex(1, today)], 'en')[0].title).not.toMatch(/today|yesterday/i);
  });

  it('should return no sections for an empty list', () => {
    expect(groupExpensesByDay([], 'en')).toEqual([]);
  });
});
