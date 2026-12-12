/** Expanded/collapsed state of the blue summary card. Default: collapsed; a saved choice wins. */
import { usePersistedBoolean } from './usePersistedBoolean';

export const SUMMARY_EXPANDED_STORAGE_KEY = 'expenseList.summaryExpanded';

export function useSummaryCardExpanded(): { expanded: boolean; setExpanded: (value: boolean) => void } {
  const [expanded, setExpanded] = usePersistedBoolean(SUMMARY_EXPANDED_STORAGE_KEY, false);
  return { expanded, setExpanded };
}
