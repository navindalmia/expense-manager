/**
 * Groups an already-sorted expense list into calendar-day sections for the
 * Group Expenses SectionList. Order is preserved: sections appear in the order
 * their first expense appears, and items keep their input order.
 */
import { isFrenchLocale } from '../i18n/resolveLocale';
import type { Expense } from '../services/expenseService';

export interface ExpenseDaySection {
  /** Local calendar day key, YYYY-MM-DD. */
  key: string;
  /** Plain date header, e.g. "12 Dec 2026". Never "Today"/"Yesterday". */
  title: string;
  data: Expense[];
}

const pad = (n: number): string => String(n).padStart(2, '0');

export function localDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Formats a date as day, short month, year in the app language (EN/FR). */
export function formatDayHeader(date: Date, locale?: string): string {
  const tag = isFrenchLocale(locale) ? 'fr-FR' : 'en-GB';
  return date.toLocaleDateString(tag, { day: 'numeric', month: 'short', year: 'numeric' });
}

const MIDNIGHT_UTC = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.0+)?Z)?$/;
const UNKNOWN_DAY_KEY = 'unknown';
const UNKNOWN_DAY_TITLE = '-';

/**
 * Date-only and midnight-UTC values are calendar dates (the date picker's
 * output), so they keep their written day instead of shifting with the device
 * timezone. Any other instant buckets by its local calendar day.
 */
export function parseExpenseDay(value: string): Date {
  const m = MIDNIGHT_UTC.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
}

export function groupExpensesByDay(expenses: Expense[], locale?: string): ExpenseDaySection[] {
  const sections: ExpenseDaySection[] = [];
  const byKey = new Map<string, ExpenseDaySection>();
  for (const expense of expenses) {
    const date = parseExpenseDay(expense.expenseDate);
    const valid = !Number.isNaN(date.getTime());
    const key = valid ? localDayKey(date) : UNKNOWN_DAY_KEY;
    let section = byKey.get(key);
    if (!section) {
      section = { key, title: valid ? formatDayHeader(date, locale) : UNKNOWN_DAY_TITLE, data: [] };
      byKey.set(key, section);
      sections.push(section);
    }
    section.data.push(expense);
  }
  return sections;
}

/**
 * Newest-first comparator using the same day the grouper buckets by
 * (parseExpenseDay), then id descending. Unparseable dates sort last.
 */
export function compareExpensesNewestFirst(a: Expense, b: Expense): number {
  const ta = parseExpenseDay(a.expenseDate).getTime();
  const tb = parseExpenseDay(b.expenseDate).getTime();
  const va = Number.isNaN(ta) ? -Infinity : ta;
  const vb = Number.isNaN(tb) ? -Infinity : tb;
  if (va !== vb) return va < vb ? 1 : -1;
  return b.id - a.id;
}
