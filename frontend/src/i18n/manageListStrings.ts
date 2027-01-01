/**
 * Strings for the Manage Labels and Manage Themes screens.
 * English only for now: the screen text was moved here unchanged.
 */
const en = {
  error: 'Error',
  edit: 'Edit',
  disable: 'Disable',
  enable: 'Enable',
  disabled: 'Disabled',
  noLabels: 'No labels yet. Labels are created from the expense-editing screen.',
  renameLabel: 'Rename Label',
  noThemes: 'No themes yet. Themes are created from the group or expense screen.',
  renameTheme: 'Rename Theme',
} as const;

export function getManageListStrings(): typeof en {
  return en;
}
