/**
 * Manage Categories strings (EN + FR).
 * The frontend has no i18n layer yet, so the locale is taken from the device.
 */
import type { ManageMasterDataStrings } from '../components/ManageMasterDataScreen';
import { isFrenchLocale } from './resolveLocale';

export interface CategoryStrings extends ManageMasterDataStrings {
  menuLabel: string;
  screenTitle: string;
  usage: (groupCount: number, expenseCount: number) => string;
}

const en: CategoryStrings = {
  menuLabel: 'Categories',
  screenTitle: 'Manage Categories',
  usage: (groups, expenses) =>
    `${groups} ${groups === 1 ? 'group' : 'groups'}, ${expenses} ${expenses === 1 ? 'expense' : 'expenses'}`,
  loading: 'Loading categories...',
  empty: 'No categories yet. Categories are created from the expense screen.',
  disabledTag: 'Disabled',
  edit: 'Edit',
  disable: 'Disable',
  enable: 'Enable',
  errorTitle: 'Error',
  renameTitle: 'Rename Category',
  save: 'Save',
  cancel: 'Cancel',
  namePlaceholder: 'Enter a name...',
  editLabel: (name) => `Edit ${name}`,
  disableLabel: (name) => `Disable ${name}`,
  enableLabel: (name) => `Enable ${name}`,
};

// French uses the singular for 0 and 1.
const fr: CategoryStrings = {
  menuLabel: 'Catégories',
  screenTitle: 'Gérer les catégories',
  usage: (groups, expenses) =>
    `${groups} ${groups > 1 ? 'groupes' : 'groupe'}, ${expenses} ${expenses > 1 ? 'dépenses' : 'dépense'}`,
  loading: 'Chargement des catégories...',
  empty: 'Aucune catégorie. Les catégories se créent depuis l’écran de dépense.',
  disabledTag: 'Désactivée',
  edit: 'Modifier',
  disable: 'Désactiver',
  enable: 'Activer',
  errorTitle: 'Erreur',
  renameTitle: 'Renommer la catégorie',
  save: 'Enregistrer',
  cancel: 'Annuler',
  namePlaceholder: 'Saisissez un nom...',
  editLabel: (name) => `Modifier ${name}`,
  disableLabel: (name) => `Désactiver ${name}`,
  enableLabel: (name) => `Activer ${name}`,
};

export function getCategoryStrings(locale?: string): CategoryStrings {
  return isFrenchLocale(locale) ? fr : en;
}
