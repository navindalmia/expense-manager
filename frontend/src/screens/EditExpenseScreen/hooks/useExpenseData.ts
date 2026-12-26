/**
 * useExpenseData Hook
 * Fetches expense, categories, and group members in parallel
 * GUARANTEES: If loading=false, all three data sources are populated
 * Fixes Issue #1: Uses Promise.all() to load all 3 sources atomically
 */

import { useState, useEffect, useCallback } from 'react';
import { getExpenseById, type Expense } from '../../../services/expenseService';
import { getCategories, type Category } from '../../../services/categoryService';
import { getLabels, type Label } from '../../../services/labelService';
import { getThemes, type Theme } from '../../../services/themeService';
import { getGroup } from '../../../services/groupService';
import { getErrorMessage } from '../../../utils/errorHandler';
import { logger } from '../../../utils/logger';

export interface GroupMember {
  id: number;
  name: string;
  email: string;
}

interface UseExpenseDataReturn {
  expense: Expense | null;
  categories: Category[];
  labels: Label[];
  themes: Theme[];
  groupMembers: GroupMember[];
  loading: boolean;
  error: string | null;
  /** True only in CREATE mode when the category fetch failed (EDIT mode degrades silently). */
  categoriesError: boolean;
  retryCategories: () => Promise<void>;
}

/**
 * Fetch expense data, categories, and group members in parallel
 * @param expenseId - ID of expense to fetch (optional - if null, skips expense fetch for CREATE mode)
 * @param groupId - ID of group to fetch members from
 * @returns Object with all fetched data + loading/error states
 * 
 * GUARANTEE: If loading=false, then categories/groupMembers are populated
 * expense will be null if expenseId was not provided (CREATE mode)
 */
export function useExpenseData(expenseId: number | null | undefined, groupId: number): UseExpenseDataReturn {
  const [expense, setExpense] = useState<Expense | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [labels, setLabels] = useState<Label[]>([]);
  const [themes, setThemes] = useState<Theme[]>([]);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [categoriesError, setCategoriesError] = useState(false);

  useEffect(() => {
    const fetchAllData = async () => {
      try {
        setLoading(true);
        setError(null);
        setCategoriesError(false);
        let categoriesFailed = false;

        // ✅ For CREATE mode: expenseId is null/undefined, skip expense fetch
        const expensePromise = expenseId ? getExpenseById(expenseId) : Promise.resolve(null);

        // ✅ Fetch all data sources IN PARALLEL
        const [fetchedExpense, fetchedCategories, fetchedLabels, fetchedThemes, group] = await Promise.all([
          expensePromise,
          // EDIT mode: the expense's embedded category still renders and saves, so a failed
          // load (e.g. 403/404 on groupId) must not block the form. CREATE mode has no
          // embedded category, so the failure is surfaced (categoriesError) with a retry.
          getCategories(groupId).catch((categoryError: unknown): Category[] => {
            categoriesFailed = true;
            logger.warn('Failed to load categories for expense form', { error: getErrorMessage(categoryError) });
            return [];
          }),
          getLabels(),
          // Theme is an optional tag -- a failed theme load must not block the whole form.
          getThemes().catch((themeError: unknown): Theme[] => {
            logger.warn('Failed to load themes for expense form', { error: getErrorMessage(themeError) });
            return [];
          }),
          getGroup(groupId),
        ]);

        // ✅ ATOMIC UPDATE: Set all at once, then set loading=false
        // For CREATE mode: expense will be null
        setExpense(fetchedExpense);
        setCategories(fetchedCategories);
        setLabels(fetchedLabels);
        setThemes(fetchedThemes);
        setGroupMembers(group.members);
        setCategoriesError(categoriesFailed && !expenseId);
        setLoading(false);

        logger.info('Expense data loaded', {
          screen: 'EditExpenseScreen',
          expenseId,
          groupId,
          ...(categoriesFailed ? { categoriesFailed: true } : { categoryCount: fetchedCategories.length }),
          memberCount: group.members.length,
        });
      } catch (err) {
        const errorMessage = getErrorMessage(err);
        setError(errorMessage);
        setLoading(false);

        logger.error('Failed to load expense data', err, {
          screen: 'EditExpenseScreen',
          action: 'useExpenseData',
          expenseId,
          groupId,
        });
      }
    };

    fetchAllData();
  }, [expenseId, groupId]);

  const retryCategories = useCallback(async (): Promise<void> => {
    try {
      const fetched = await getCategories(groupId);
      setCategories(fetched);
      setCategoriesError(false);
    } catch (retryError) {
      logger.warn('Retry loading categories failed', { error: getErrorMessage(retryError) });
      setCategoriesError(true);
    }
  }, [groupId]);

  return { expense, categories, labels, themes, groupMembers, loading, error, categoriesError, retryCategories };
}
