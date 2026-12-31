/**
 * Edit Group modal strings. English only, as the modal has always been (French devices included);
 * translating them is a visible change, so it is left as a follow-up.
 */
export interface EditGroupStrings {
  title: string;
  settingsHeading: string;
  nameLabel: string;
  namePlaceholder: string;
  descriptionLabel: string;
  descriptionPlaceholder: string;
  currencyLabel: string;
  membersHeading: (count: number | undefined) => string;
  inviteHelp: string;
  manageMembers: string;
  save: string;
}

const en: EditGroupStrings = {
  title: 'Edit Group',
  settingsHeading: 'Group Settings',
  nameLabel: 'Group Name',
  namePlaceholder: 'Group name',
  descriptionLabel: 'Description',
  descriptionPlaceholder: 'Group description (optional)',
  currencyLabel: 'Currency',
  membersHeading: (count: number | undefined): string => `👥 Members ${count === undefined ? '' : `(${count})`}`,
  inviteHelp: 'Click the button below to invite members to this group by email',
  manageMembers: '+ Add or Invite Members',
  save: 'Save Changes',
};

export function getEditGroupStrings(): EditGroupStrings {
  return en;
}
