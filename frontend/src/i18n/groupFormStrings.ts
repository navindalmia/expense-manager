/**
 * Strings shared by the Create Group and Edit Group forms.
 * English only, as these screens have always been (French devices included); translating them is a
 * visible change, so it is left as a follow-up.
 */
export interface GroupFormStrings {
  nameRequired: string;
  nameTooLong: string;
  descriptionTooLong: string;
  errorTitle: string;
  themeLabel: string;
  themePlaceholder: string;
  themeDropdownTitle: string;
  themeSearchPlaceholder: string;
  cancel: string;
}

const en: GroupFormStrings = {
  nameRequired: 'Group name is required',
  nameTooLong: 'Group name must be less than 100 characters',
  descriptionTooLong: 'Description must be less than 500 characters',
  errorTitle: 'Error',
  themeLabel: 'Theme (optional)',
  themePlaceholder: 'Select theme...',
  themeDropdownTitle: 'Select Theme',
  themeSearchPlaceholder: 'Search themes...',
  cancel: 'Cancel',
};

export function getGroupFormStrings(): GroupFormStrings {
  return en;
}
