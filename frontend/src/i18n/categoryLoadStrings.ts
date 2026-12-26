/**
 * Category load-failure strings for the Add Expense form (EN + FR).
 * The frontend has no i18n layer yet, so the locale is taken from the device.
 */
import { isFrenchLocale } from './resolveLocale';

export interface CategoryLoadStrings {
  loadFailed: string;
  retry: string;
}

const en: CategoryLoadStrings = {
  loadFailed: 'Could not load categories.',
  retry: 'Retry',
};

const fr: CategoryLoadStrings = {
  loadFailed: 'Impossible de charger les catégories.',
  retry: 'Réessayer',
};

export function getCategoryLoadStrings(locale?: string): CategoryLoadStrings {
  return isFrenchLocale(locale) ? fr : en;
}
