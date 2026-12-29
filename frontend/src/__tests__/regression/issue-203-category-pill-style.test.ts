/** Regression for issue #203: the category chip lost its pill background when the card was restyled. */
import { describe, it, expect } from 'vitest';

describe('expense card category chip (issue #203)', () => {
  it('should keep the category chip styled as a pill with background, padding and radius', async () => {
    const { styles } = await import('../../screens/ExpenseListScreen.styles');
    expect(styles.expenseCategory).toMatchObject({
      fontSize: 12,
      color: '#666',
      backgroundColor: '#f0f0f0',
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 4,
      alignSelf: 'flex-start',
    });
  });
});
