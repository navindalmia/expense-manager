/**
 * Strings for small shared components.
 * English only for now: the screen text was moved here unchanged.
 */
const en = {
  done: 'Done',
  retry: 'Retry',
  tryAgain: 'Try Again',
  retryExpensesA11y: 'Retry loading expenses',
  dismiss: 'Dismiss',
  currencyLoadFailed: 'Could not load currencies.',
  noCurrencies: 'No currencies are available.',
  selectDate: 'Select Date',
  payer: 'Payer',
} as const;

export function getCommonStrings(): typeof en {
  return en;
}
