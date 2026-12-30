import { describe, it, expect } from 'vitest';
import { getScreenStrings } from '../i18n/screenStrings';

describe('screenStrings', () => {
  it('should keep the delete message wording for 0, 1 and many expenses', () => {
    const { deleteMessage } = getScreenStrings();
    expect(deleteMessage('Trip', 0)).toBe(
      'Are you sure you want to delete "Trip"? The group will be removed for all members. Contact support if this was a mistake.',
    );
    expect(deleteMessage('Trip', 1)).toContain('This group has 1 expense.');
    expect(deleteMessage('Trip', 3)).toContain('This group has 3 expenses.');
  });
});
