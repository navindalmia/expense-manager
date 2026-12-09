/**
 * Collapse state for the middle (spend / status) rows of expense cards.
 *
 * - `compact` is the all-cards choice, persisted in AsyncStorage. Default: true (collapsed)
 *   when no choice is saved; a saved choice wins.
 * - Each card can override it with its own toggle; flipping `compact` clears every override
 *   so all cards match the new choice.
 */
import { useCallback, useState } from 'react';
import { usePersistedBoolean } from './usePersistedBoolean';

export const COMPACT_VIEW_STORAGE_KEY = 'expenseList.compactView';

export interface CollapsibleCards {
  compact: boolean;
  setCompact: (value: boolean) => void;
  isCollapsed: (id: number) => boolean;
  toggleCard: (id: number) => void;
}

export function useCollapsibleCards(): CollapsibleCards {
  const [compact, setCompactPersisted] = usePersistedBoolean(COMPACT_VIEW_STORAGE_KEY, true);
  const [overrides, setOverrides] = useState<Record<number, boolean>>({});

  const setCompact = useCallback(
    (value: boolean): void => {
      setCompactPersisted(value);
      setOverrides({});
    },
    [setCompactPersisted],
  );

  const isCollapsed = useCallback(
    (id: number): boolean => overrides[id] ?? compact,
    [overrides, compact],
  );

  const toggleCard = useCallback(
    (id: number): void => {
      setOverrides(prev => ({ ...prev, [id]: !(prev[id] ?? compact) }));
    },
    [compact],
  );

  return { compact, setCompact, isCollapsed, toggleCard };
}
