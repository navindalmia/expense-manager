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

export function groupExpensesByDay(expenses: Expense[], locale?: string): ExpenseDaySection[] {
  const sections: ExpenseDaySection[] = [];
  const byKey = new Map<string, ExpenseDaySection>();
  for (const expense of expenses) {
    const date = new Date(expense.expenseDate);
    const key = localDayKey(date);
    let section = byKey.get(key);
    if (!section) {
      section = { key, title: formatDayHeader(date, locale), data: [] };
      byKey.set(key, section);
      sections.push(section);
    }
    section.data.push(expense);
  }
  return sections;
}
