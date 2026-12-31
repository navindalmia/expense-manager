/** Home's group list: loading, refresh and error state, reloaded on every screen focus. */
import { useState, useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { http } from '../api/http';
import { logger } from '../utils/logger';
import { useListStatus } from './useListStatus';
import { getErrorMessage } from '../utils/errorHandler';
import type { Group } from '../services/groupService';

export function useGroups(logout: () => Promise<void> | void) {
  const [groups, setGroups] = useState<Group[]>([]);
  const { loading, setLoading, refreshing, setRefreshing, error, setError } = useListStatus();

  /**
   * Monotonic request id: only the newest fetch may write state, so a slow
   * older response can never overwrite a newer one or an optimistic merge.
   */
  const latestRequestRef = useRef(0);

  /**
   * Fetch all groups from backend.
   * `silent` (background refresh): no error screen, keeps the current list on failure.
   */
  const loadGroups = useCallback(async (options: { silent?: boolean } = {}) => {
    const silent = options.silent === true;
    const requestId = ++latestRequestRef.current;
    const isStale = () => requestId !== latestRequestRef.current;
    try {
      if (!silent) setError(null);
      const response = await http.get('/groups');
      if (isStale()) return;
      setGroups(response.data.data || []);
    } catch (err: unknown) {
      if (isStale()) return;
      const failure = err as { status?: number; data?: { error?: string } } | null | undefined;
      // Handle expired token - logout and redirect to login
      if (failure?.status === 401 || failure?.data?.error === 'AUTH_FAILED') {
        logger.info('Token expired, logging out', {
          screen: 'HomeScreen',
          status: failure?.status,
        });
        await logout();
        return;
      }

      if (silent) {
        logger.error('Failed to refresh groups', err, {
          screen: 'HomeScreen',
          action: 'refreshGroups',
        });
        return;
      }
      const errorMessage = getErrorMessage(err);
      setError(errorMessage);
      logger.error('Failed to load groups', err, {
        screen: 'HomeScreen',
        action: 'loadGroups',
      });
    } finally {
      if (!isStale()) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [logout]);

  /**
   * Load groups when screen comes into focus
   * This ensures new groups appear immediately after creation
   * without requiring manual refresh
   */
  useFocusEffect(
    useCallback(() => {
      loadGroups();
    }, [loadGroups])
  );

  /**
   * Handle pull-to-refresh
   */
  const handleRefresh = () => {
    setRefreshing(true);
    loadGroups();
  };

  return { groups, setGroups, loading, refreshing, error, loadGroups, handleRefresh };
}
