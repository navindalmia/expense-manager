/**
 * Expense card strings (EN + FR) for the Group Expenses screen.
 * The frontend has no i18n layer yet, so the locale is taken from the device.
 */
import { isFrenchLocale } from './resolveLocale';

export interface ExpenseCardStrings {
  paidBy: (name: string) => string;
  you: string;
  yourShare: string;
  unknownPayer: string;
  compactView: string;
  expandCard: string;
  collapseCard: string;
  expandSummary: string;
  collapseSummary: string;
  balance: string;
  owed: string;
  owe: string;
}

const en: ExpenseCardStrings = {
  paidBy: (name: string): string => `paid by ${name}`,
  you: 'you',
  yourShare: 'Your share',
  unknownPayer: 'Unknown',
  compactView: 'Compact view',
  expandCard: 'Show details',
  collapseCard: 'Hide details',
  expandSummary: 'Show summary',
  collapseSummary: 'Hide summary',
  balance: 'Balance',
  owed: 'Owed',
  owe: 'Owe',
};

const fr: ExpenseCardStrings = {
  paidBy: (name: string): string => `payé par ${name}`,
  you: 'vous',
  yourShare: 'Votre part',
  unknownPayer: 'Inconnu',
  compactView: 'Vue compacte',
  expandCard: 'Afficher les détails',
  collapseCard: 'Masquer les détails',
  expandSummary: 'Afficher le résumé',
  collapseSummary: 'Masquer le résumé',
  balance: 'Solde',
  owed: 'On vous doit',
  owe: 'Vous devez',
};

export function getExpenseCardStrings(locale?: string): ExpenseCardStrings {
  return isFrenchLocale(locale) ? fr : en;
}

interface PayerRef {
  id: number;
  name?: string | null;
}

/**
 * Builds the "paid by X" label: "you" when the payer is the logged-in user,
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
