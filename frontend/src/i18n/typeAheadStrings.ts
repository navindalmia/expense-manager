/**
 * Strings for the type-ahead dropdown's list and "Add new" form.
 * English only for now: the screen text was moved here unchanged.
 */
const en = {
  addNew: '+ Add new',
  back: '‹ Back',
  namePlaceholder: 'Enter a name...',
  create: 'Create',
} as const;

export function getTypeAheadStrings(): typeof en {
  return en;
}
