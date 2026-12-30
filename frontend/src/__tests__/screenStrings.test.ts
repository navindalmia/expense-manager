import { describe, it, expect } from 'vitest';
import { getScreenStrings } from '../i18n/screenStrings';

describe('screenStrings', () => {
  it('should return English and French labels by locale', () => {
    expect(getScreenStrings('en-GB').deleteGroup).toBe('Delete Group');
    expect(getScreenStrings('fr-FR').deleteGroup).toBe('Supprimer le groupe');
  });

  it('should keep the English delete message wording for 0, 1 and many expenses', () => {
    const { deleteMessage } = getScreenStrings('en');
    expect(deleteMessage('Trip', 0)).toBe(
      'Are you sure you want to delete "Trip"? The group will be removed for all members. Contact support if this was a mistake.',
    );
    expect(deleteMessage('Trip', 1)).toContain('This group has 1 expense.');
    expect(deleteMessage('Trip', 3)).toContain('This group has 3 expenses.');
  });

  it('should pluralise the French delete message', () => {
    const { deleteMessage } = getScreenStrings('fr');
    expect(deleteMessage('Trip', 1)).toContain('1 dépense.');
    expect(deleteMessage('Trip', 2)).toContain('2 dépenses.');
  });
});
