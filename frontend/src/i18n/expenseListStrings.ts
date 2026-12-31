/**
 * Strings for the Group Expenses header, card metrics and empty state.
 * English only for now: the screen text was moved here unchanged.
 */
const en = {
  fallbackTitle: 'Expenses',
  add: '+ Add',
  addA11y: 'Add new expense',
  thisExpense: 'This Expense',
  totalTillNow: 'Total Till Now',
  spend: 'Spend:',
  status: 'Status:',
  owed: (currency: string, amount: string): string => `Owed ${currency} ${amount}`,
  owe: (currency: string, amount: string): string => `Owe ${currency} ${amount}`,
  even: (currency: string): string => `Even ${currency} 0.00`,
  noCategory: 'N/A',
  emptyA11y: 'No expenses. Add your first expense to get started',
  emptyTitle: 'No expenses yet',
  emptySubtitle: 'Add your first expense to get started',
  addFirst: 'Add First Expense',
  addFirstA11y: 'Add your first expense',
} as const;

export function getExpenseListStrings(): typeof en {
  return en;
}
