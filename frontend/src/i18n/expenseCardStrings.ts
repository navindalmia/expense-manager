/**
 * Expense card strings (EN + FR) for the Group Expenses screen.
 * The frontend has no i18n layer yet, so the locale is taken from the device.
 */
import { isFrenchLocale } from './resolveLocale';

export interface ExpenseCardStrings {
  paidBy: (name: string) => string;
  paidByLabel: string;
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
  total: string;
  myPersonal: string;
  settlementLink: string;
  summaryA11y: (total: string, share: string, balance: string) => string;
}

export interface BalanceView {
  /** 'Owed' / 'Owe' or '' when the rounded balance is exactly zero. */
  label: string;
  amount: string;
  color: string;
}

/** Derives sign, colour, label and amount from ONE value rounded to 2 dp (no float-noise 'Owe 0.00'). */
export function formatBalance(balance: number, currency: string, strings: ExpenseCardStrings): BalanceView {
  const rounded = Math.round(balance * 100) / 100;
  const amount = `${currency} ${Math.abs(rounded).toFixed(2)}`;
  if (rounded > 0) return { label: strings.owed, amount, color: '#28a745' };
  if (rounded < 0) return { label: strings.owe, amount, color: '#dc3545' };
  return { label: '', amount, color: '#6c757d' };
}

const en: ExpenseCardStrings = {
  paidBy: (name: string): string => `Paid by ${name}`,
  paidByLabel: 'Paid by',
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
  total: 'Total',
  myPersonal: 'My Personal',
  settlementLink: 'Tap to see settlement breakdown →',
  summaryA11y: (total, share, balance) => `Total: ${total}, Your share: ${share}, Balance: ${balance}`,
};

const fr: ExpenseCardStrings = {
  paidBy: (name: string): string => `Payé par ${name}`,
  paidByLabel: 'Payé par',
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
  total: 'Total',
  myPersonal: 'Mon total',
  settlementLink: 'Touchez pour voir le détail des remboursements →',
  summaryA11y: (total, share, balance) => `Total : ${total}, Votre part : ${share}, Solde : ${balance}`,
};

export function getExpenseCardStrings(locale?: string): ExpenseCardStrings {
  return isFrenchLocale(locale) ? fr : en;
}

interface PayerRef {
  id: number;
  name?: string | null;
}

/** The payer part only: "you" for the logged-in user, the name otherwise, or a neutral fallback. */
export function formatPayerName(
  paidBy: PayerRef | null | undefined,
  currentUserId: number | undefined,
  strings: ExpenseCardStrings = getExpenseCardStrings(),
): string {
  if (!paidBy) return strings.unknownPayer;
  if (currentUserId !== undefined && paidBy.id === currentUserId) return strings.you;
  const name = paidBy.name?.trim();
  return name ? name : strings.unknownPayer;
}

/** Full "Paid by X" text (used for the accessibility label). */
export function formatPaidByLabel(
  paidBy: PayerRef | null | undefined,
  currentUserId: number | undefined,
  strings: ExpenseCardStrings = getExpenseCardStrings(),
): string {
  return strings.paidBy(formatPayerName(paidBy, currentUserId, strings));
}
