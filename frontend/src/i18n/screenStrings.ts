/**
 * Strings (EN + FR) for the Home menu, About screen and delete-group dialog.
 * The frontend has no i18n layer yet, so the locale is taken from the device.
 */
import { isFrenchLocale } from './resolveLocale';

export interface ScreenStrings {
  menu: string;
  build: string;
  update: string;
  deleteGroup: string;
  deleteConfirm: string;
  deleteCreatorOnlyHint: string;
  deleteMessage: (groupName: string, expenseCount: number) => string;
}

const en: ScreenStrings = {
  menu: 'Menu',
  build: 'Build',
  update: 'Update',
  deleteGroup: 'Delete Group',
  deleteConfirm: 'Delete',
  deleteCreatorOnlyHint: 'Only the group creator can delete this group.',
  deleteMessage: (groupName: string, expenseCount: number): string => {
    const notice = 'The group will be removed for all members. Contact support if this was a mistake.';
    const question = `Are you sure you want to delete "${groupName}"?`;
    if (expenseCount <= 0) return `${question} ${notice}`;
    const noun = expenseCount === 1 ? 'expense' : 'expenses';
    return `This group has ${expenseCount} ${noun}. Deleting the group will remove your access to them too. ${notice} ${question}`;
  },
};

const fr: ScreenStrings = {
  menu: 'Menu',
  build: 'Version de build',
  update: 'Mise à jour',
  deleteGroup: 'Supprimer le groupe',
  deleteConfirm: 'Supprimer',
  deleteCreatorOnlyHint: 'Seul le créateur du groupe peut le supprimer.',
  deleteMessage: (groupName: string, expenseCount: number): string => {
    const notice = "Le groupe sera supprimé pour tous les membres. Contactez l'assistance en cas d'erreur.";
    const question = `Voulez-vous vraiment supprimer « ${groupName} » ?`;
    if (expenseCount <= 0) return `${question} ${notice}`;
    const noun = expenseCount === 1 ? 'dépense' : 'dépenses';
    return `Ce groupe contient ${expenseCount} ${noun}. Sa suppression vous en retirera aussi l'accès. ${notice} ${question}`;
  },
};

export function getScreenStrings(locale?: string): ScreenStrings {
  return isFrenchLocale(locale) ? fr : en;
}
