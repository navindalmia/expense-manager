/**
 * Expense card strings (EN + FR) for the Group Expenses screen.
 * The frontend has no i18n layer yet, so the locale is taken from the device.
 */
import { isFrenchLocale } from './resolveLocale';

export interface ExpenseCardStrings {
  paidBy: (name: string) => string;
  you: string;
  unknownPayer: string;
}

const en: ExpenseCardStrings = {
  paidBy: (name: string): string => `Paid by ${name}`,
  you: 'You',
  unknownPayer: 'Unknown',
};

const fr: ExpenseCardStrings = {
  paidBy: (name: string): string => `Payé par ${name}`,
  you: 'vous',
  unknownPayer: 'Inconnu',
};

export function getExpenseCardStrings(locale?: string): ExpenseCardStrings {
  return isFrenchLocale(locale) ? fr : en;
}

interface PayerRef {
  id: number;
  name?: string | null;
}

/**
 * Builds the "Paid by X" label: "You" when the payer is the logged-in user,
 * the payer's name otherwise, and a neutral fallback if the payer is missing.
 */
export function formatPaidByLabel(
  paidBy: PayerRef | null | undefined,
  currentUserId: number | undefined,
  strings: ExpenseCardStrings = getExpenseCardStrings(),
): string {
  if (!paidBy) return strings.paidBy(strings.unknownPayer);
  if (currentUserId !== undefined && paidBy.id === currentUserId) return strings.paidBy(strings.you);
  const name = paidBy.name?.trim();
  return strings.paidBy(name ? name : strings.unknownPayer);
}
