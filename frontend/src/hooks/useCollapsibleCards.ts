/**
 * Collapse state for the middle (spend / status) rows of expense cards.
 *
 * - `compact` is the all-cards choice, persisted in AsyncStorage. Default: true (collapsed)
 *   when no choice is saved; a saved choice wins.
 * - Each card can override it with its own toggle; flipping `compact` clears every override
 *   so all cards match the new choice.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../utils/logger';

export const COMPACT_VIEW_STORAGE_KEY = 'expenseList.compactView';

export interface CollapsibleCards {
  compact: boolean;
  setCompact: (value: boolean) => void;
  isCollapsed: (id: number) => boolean;
  toggleCard: (id: number) => void;
}

export function useCollapsibleCards(): CollapsibleCards {
  const [compact, setCompactState] = useState<boolean>(true);
  const [overrides, setOverrides] = useState<Record<number, boolean>>({});
  // Once the user flips the switch, a late storage read must not overwrite their choice.
  const userChangedRef = useRef<boolean>(false);

  useEffect(() => {
    let active = true;
    const load = async (): Promise<void> => {
      try {
        const raw = await AsyncStorage.getItem(COMPACT_VIEW_STORAGE_KEY);
        if (active && !userChangedRef.current && (raw === 'true' || raw === 'false')) {
          setCompactState(raw === 'true');
        }
      } catch (err) {
        logger.warn('Failed to read compact view preference', { error: String(err) });
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const setCompact = useCallback((value: boolean): void => {
    userChangedRef.current = true;
    setCompactState(value);
    setOverrides({});
    AsyncStorage.setItem(COMPACT_VIEW_STORAGE_KEY, String(value)).catch((err: unknown) => {
      logger.warn('Failed to save compact view preference', { error: String(err) });
    });
  }, []);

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
