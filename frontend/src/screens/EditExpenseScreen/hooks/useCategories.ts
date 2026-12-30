/**
 * The group's category list and its load state: one source for the first load,
 * the Retry action and the refresh each time the picker opens.
 */

import { useState, useCallback } from 'react';
import { getCategories, type Category } from '../../../services/categoryService';
import { getErrorMessage } from '../../../utils/errorHandler';
import { logger } from '../../../utils/logger';

interface CategoryLoad {
  categories: Category[];
  failed: boolean;
}

export interface UseCategoriesReturn {
  categories: Category[];
  /** Every row seen in any load, so a selected id stays resolvable after a newer list drops it. */
  knownCategories: Category[];
  categoriesError: boolean;
  /** First load. Never rejects, and changes no state until passed to applyLoad. */
  loadCategories: () => Promise<CategoryLoad>;
  applyLoad: (load: CategoryLoad, surfaceError: boolean) => void;
  retryCategories: () => Promise<void>;
  /** Best effort: on failure the list already loaded stays. */
  refreshCategories: (isStale: () => boolean) => Promise<void>;
}

export function useCategories(groupId: number): UseCategoriesReturn {
  const [categories, setCategories] = useState<Category[]>([]);
  const [knownCategories, setKnownCategories] = useState<Category[]>([]);
  const [categoriesError, setCategoriesError] = useState(false);

  const replaceList = useCallback((list: Category[]): void => {
    setCategories(list);
    setKnownCategories((known) => [...known, ...list.filter((c) => !known.some((k) => k.id === c.id))]);
  }, []);

  const loadCategories = useCallback(async (): Promise<CategoryLoad> => {
    try {
      return { categories: await getCategories(groupId), failed: false };
    } catch (loadError) {
      logger.warn('Failed to load categories for expense form', { error: getErrorMessage(loadError) });
      return { categories: [], failed: true };
    }
  }, [groupId]);

  const applyLoad = useCallback((load: CategoryLoad, surfaceError: boolean): void => {
    replaceList(load.categories);
    setCategoriesError(load.failed && surfaceError);
  }, [replaceList]);

  const retryCategories = useCallback(async (): Promise<void> => {
    try {
      replaceList(await getCategories(groupId));
      setCategoriesError(false);
    } catch (retryError) {
      logger.warn('Retry loading categories failed', { error: getErrorMessage(retryError) });
      setCategoriesError(true);
    }
  }, [groupId, replaceList]);

  const refreshCategories = useCallback(async (isStale: () => boolean): Promise<void> => {
    try {
      const latest = await getCategories(groupId);
      if (isStale() || !Array.isArray(latest)) return;
      replaceList(latest);
      setCategoriesError(false);
    } catch (refreshError) {
      logger.warn('Failed to refresh categories', { error: getErrorMessage(refreshError) });
    }
  }, [groupId, replaceList]);

  return { categories, knownCategories, categoriesError, loadCategories, applyLoad, retryCategories, refreshCategories };
}
