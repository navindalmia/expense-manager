/**
 * Strings for the Home menu, About screen and delete-group dialog.
 * French translations are not added yet (the owner has not asked for that visible change).
 */
export interface ScreenStrings {
  menu: string;
  build: string;
  update: string;
  release: string;
  localBuild: string;
  deleteGroup: string;
  deleteConfirm: string;
  deleteCreatorOnlyHint: string;
  deleteMessage: (groupName: string, expenseCount: number) => string;
}

const en: ScreenStrings = {
  menu: 'Menu',
  build: 'Build',
  update: 'Update',
  release: 'Release',
  localBuild: 'Local build',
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

/** English only for now: showing French here would change what French devices see today. */
export function getScreenStrings(): ScreenStrings {
  return en;
}
