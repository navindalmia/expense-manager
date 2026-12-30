/**
 * Add Member modal strings (EN + FR).
 * The frontend has no i18n layer yet, so the locale is taken from the device.
 */
import { isFrenchLocale } from './resolveLocale';

export interface AddMemberStrings {
  shareViaWhatsApp: string;
  inviteMessage: (groupName: string) => string;
  shareFailedTitle: string;
  shareFailedBody: string;
  title: string;
  subtitle: (groupName: string | undefined) => string;
  emailLabel: string;
  emailPlaceholder: string;
  add: string;
  addSuccess: string;
  membersTitle: (count: number) => string;
  remove: string;
  close: string;
  emailRequired: string;
  emailInvalid: string;
  removeTitle: string;
  removeConfirm: (memberName: string) => string;
  removeFailed: (reason: string) => string;
  errorTitle: string;
  noGroupSelected: string;
}

type TranslatedKey = 'shareViaWhatsApp' | 'inviteMessage' | 'shareFailedTitle' | 'shareFailedBody';

// These have only ever been shown in English, French devices included. Translating them is a visible
// change, so it is left as a follow-up.
const untranslated: Omit<AddMemberStrings, TranslatedKey> = {
  title: 'Add Members',
  subtitle: (groupName: string | undefined): string => `Invite people to join "${groupName ?? ''}"`,
  emailLabel: 'Email Address',
  emailPlaceholder: 'member@example.com',
  add: 'Add',
  addSuccess: 'Member added successfully!',
  membersTitle: (count: number): string => `Group Members (${count})`,
  remove: 'Remove',
  close: 'Close',
  emailRequired: 'Please enter an email address',
  emailInvalid: 'Please enter a valid email address',
  removeTitle: 'Remove Member',
  removeConfirm: (memberName: string): string => `Remove ${memberName} from the group?`,
  removeFailed: (reason: string): string => `Failed to remove member: ${reason}`,
  errorTitle: 'Error',
  noGroupSelected: 'No group selected',
};

const en: AddMemberStrings = {
  shareViaWhatsApp: 'Share via WhatsApp',
  inviteMessage: (groupName: string): string =>
    `Hey! I've invited you to join "${groupName}" in Expense Manager. It's a great app for splitting expenses with friends and family. Check it out!`,
  shareFailedTitle: 'Could not open WhatsApp',
  shareFailedBody: 'We could not open WhatsApp. Please check that it is installed and try again.',
  ...untranslated,
};

const fr: AddMemberStrings = {
  shareViaWhatsApp: 'Partager via WhatsApp',
  inviteMessage: (groupName: string): string =>
    `Salut ! Je t'ai invité(e) à rejoindre "${groupName}" dans Expense Manager. C'est une excellente application pour partager les dépenses entre amis et en famille. Jette un oeil !`,
  shareFailedTitle: "Impossible d'ouvrir WhatsApp",
  shareFailedBody: "Nous n'avons pas pu ouvrir WhatsApp. Vérifiez qu'il est installé et réessayez.",
  ...untranslated,
};

export function getAddMemberStrings(locale?: string): AddMemberStrings {
  return isFrenchLocale(locale) ? fr : en;
}
