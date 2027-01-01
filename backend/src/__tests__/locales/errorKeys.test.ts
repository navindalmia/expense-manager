import i18next from '../../utils/i18n';

// The English text clients received before these errors moved to keys.
const ENGLISH: ReadonlyArray<[string, string]> = [
  ['EXPENSE.FETCH_ERROR', 'Failed to fetch expenses'],
  ['EXPENSE.FETCH_ONE_ERROR', 'Failed to fetch expense'],
  ['EXPENSE.CREATE_ERROR', 'Failed to create expense'],
  ['EXPENSE.UPDATE_ERROR', 'Failed to update expense'],
  ['EXPENSE.DELETE_ERROR', 'Failed to delete expense'],
  ['EXPENSE.PAYER_NOT_MEMBER', 'Payer is not a member of this group'],
  ['EXPENSE.TITLE_REQUIRED', 'Expense title is required'],
  ['EXPENSE.AMOUNT_NOT_POSITIVE', 'Expense amount must be greater than 0'],
  ['GENERAL.RELATED_RECORD_NOT_FOUND', 'Related record not found'],
  ['GENERAL.DATABASE_ERROR', 'Database error occurred'],
  ['GROUP.ID_REQUIRED', 'Group ID is required'],
  ['GROUP.ID_INVALID', 'Invalid group ID'],
  ['GROUP.MEMBER_IDS_REQUIRED', 'Group ID and member ID are required'],
  ['GROUP.MEMBER_IDS_INVALID', 'Invalid group ID or member ID'],
  ['GROUP.FETCH_ERROR', 'Failed to fetch groups'],
  ['GROUP.LOOKUP_NOT_FOUND', 'Group not found'],
  ['GROUP.ALREADY_MEMBER', 'User is already a member of this group'],
  ['GROUP.EDIT_UNAUTHORIZED', 'Unauthorized: Only group creator can edit group'],
  ['GROUP.NAME_EMPTY', 'Group name cannot be empty'],
  ['GROUP.NAME_LENGTH', 'Group name must be less than 100 characters'],
  ['GROUP.DESCRIPTION_LENGTH', 'Description must be less than 500 characters'],
];

describe('error keys that replaced literal messages', () => {
  it.each(ENGLISH)('should render %s with the unchanged English text', (key, text) => {
    expect(i18next.t(key, { lng: 'en' })).toBe(text);
  });

  it.each(ENGLISH)('should have French text for %s', (key, text) => {
    const french = i18next.t(key, { lng: 'fr' });

    expect(french).not.toBe(key);
    expect(french).not.toBe(text);
  });
});
