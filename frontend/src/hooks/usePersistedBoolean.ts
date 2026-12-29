/**
 * A boolean UI preference persisted in AsyncStorage.
 * A saved 'true'/'false' wins over the default; any other stored value falls back to the default.
 * Once the user changes it, a late storage read never overwrites their choice.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { logger } from '../utils/logger';

export function usePersistedBoolean(
  storageKey: string,
  defaultValue: boolean,
): [boolean, (value: boolean) => void] {
  const [value, setValueState] = useState<boolean>(defaultValue);
  const userChangedRef = useRef<boolean>(false);

  useEffect(() => {
    let active = true;
    const load = async (): Promise<void> => {
      try {
        const raw = await AsyncStorage.getItem(storageKey);
        if (active && !userChangedRef.current && (raw === 'true' || raw === 'false')) {
          setValueState(raw === 'true');
        }
      } catch (err) {
        logger.warn('Failed to read preference', { key: storageKey, error: String(err) });
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [storageKey]);

  const setValue = useCallback(
    (next: boolean): void => {
      userChangedRef.current = true;
      setValueState(next);
      AsyncStorage.setItem(storageKey, String(next)).catch((err: unknown) => {
        logger.warn('Failed to save preference', { key: storageKey, error: String(err) });
      });
    },
    [storageKey],
  );

  return [value, setValue];
}
