/**
 * Strings for the settlement breakdown screen.
 * English only for now: the screen text was moved here unchanged.
 */
const en = {
  paid: 'Paid:',
  owesInSplits: 'Owes in splits:',
  owesTo: 'Owes to:',
  isOwedBy: 'Is owed by:',
  heading: 'Settlement Breakdown',
  empty: 'No settlement data',
  emptyHint: 'No members to settle with',
} as const;

export function getSettlementStrings(): typeof en {
  return en;
}
