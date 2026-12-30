/**
 * Create Group screen strings. English only, as the screen has always been (French devices included);
 * translating them is a visible change, so it is left as a follow-up.
 */
export interface CreateGroupStrings {
  nameLabel: string;
  namePlaceholder: string;
  nameAccessibility: string;
  descriptionLabel: string;
  descriptionPlaceholder: string;
  descriptionAccessibility: string;
  currencyLabel: string;
  create: string;
  creating: string;
  createAccessibility: string;
  successTitle: string;
  created: string;
  createdAndInvited: string;
}

const en: CreateGroupStrings = {
  nameLabel: 'Group Name',
  namePlaceholder: 'e.g., March 2024, Paris Trip',
  nameAccessibility: 'Group name',
  descriptionLabel: 'Description (Optional)',
  descriptionPlaceholder: 'What is this group for?',
  descriptionAccessibility: 'Group description',
  currencyLabel: 'Default Currency',
  create: 'Create',
  creating: 'Creating...',
  createAccessibility: 'Create group',
  successTitle: 'Success',
  created: 'Group created!',
  createdAndInvited: 'Group created! Members invited.',
};

export function getCreateGroupStrings(): CreateGroupStrings {
  return en;
}
