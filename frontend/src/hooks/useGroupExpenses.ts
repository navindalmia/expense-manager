/** A group's expenses, newest first: loading, refresh and error state, reloaded on screen focus. */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { getGroupExpenses, type Expense } from '../services/expenseService';
import { getErrorMessage } from '../utils/errorHandler';
import { logger } from '../utils/logger';
import { useListStatus } from './useListStatus';
import { compareExpensesNewestFirst } from '../utils/groupExpensesByDay';

export function useGroupExpenses(groupId: number) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const { loading, setLoading, refreshing, setRefreshing, error, setError } = useListStatus();
  // Primary currency, from the newest expense
  const [currencyPreference, setCurrencyPreference] = useState<string>('GBP');

  // Memoized so the effects below do not loop.
  const loadExpenses = useCallback(async () => {
    try {
      setError(null);
      const data = await getGroupExpenses(groupId);
      // Newest expenseDate first, then highest id (deterministic order)
      const sorted = data.sort(compareExpensesNewestFirst);
      setExpenses(sorted);
      if (sorted.length > 0) {
        setCurrencyPreference(sorted[0].currency?.code || 'USD');
      }
    } catch (err) {
      setError(getErrorMessage(err));
      logger.error('Failed to load expenses', err, {
        screen: 'ExpenseListScreen',
        action: 'loadExpenses',
        groupId,
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [groupId]);

  // Reload when the screen is reused for another group.
  useEffect(() => {
    loadExpenses();
  }, [groupId, loadExpenses]);

  // The mount-time focus is skipped (the effect above already loads); later focuses refresh the list.
  const isInitialRenderRef = useRef(true);

  useFocusEffect(
    useCallback(() => {
      if (isInitialRenderRef.current) {
        isInitialRenderRef.current = false;
        return;
      }
      loadExpenses();
    }, [loadExpenses, groupId])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadExpenses();
  };

  return { expenses, loading, refreshing, error, currencyPreference, handleRefresh };
}
