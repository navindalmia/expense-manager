/**
 * Strings for Home's header, group card and empty state.
 * English only for now: the screen text was moved here unchanged.
 */
const en = {
  appName: 'ExpenseShare',
  tagline: 'Track personal expenses or split Group ones!',
  sectionTitle: 'Expense Groups',
  newGroup: '+ New',
  newGroupA11y: 'Create new group',
  groupMeta: (expenses: number, members: number): string => `${expenses} expenses • ${members} members`,
  groupA11y: (name: string, expenses: number): string => `${name}, ${expenses} expenses`,
  yourShare: (amount: string): string => `Your share: ${amount}`,
  editGroup: '✏️ Edit Group',
  emptyA11y: 'No groups yet. Create one to get started',
  emptyTitle: 'No expense groups yet',
  emptySubtitle: 'Create a new group to start tracking expenses',
  createGroup: '+ Create Group',
  createGroupA11y: 'Create a new group',
} as const;

export function getHomeStrings(): typeof en {
  return en;
}
