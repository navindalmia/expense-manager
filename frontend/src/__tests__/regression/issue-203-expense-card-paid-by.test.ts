/**
 * Regression for issue #203: expense cards on the Group Expenses screen did
 * not show who paid. The card now renders a "Paid by <name>" line at the top
 * (testID expense-paid-by-<id>), using "You" for the logged-in user.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { formatPaidByLabel, getExpenseCardStrings } from '../../i18n/expenseCardStrings';

const screenSource = readFileSync(
  resolve(__dirname, '../../screens/ExpenseListScreen.tsx'),
  'utf8',
);

describe('issue #203 expense card shows who paid', () => {
  it('should label the payer as "You" when the logged-in user paid', () => {
    expect(formatPaidByLabel({ id: 7, name: 'Navin' }, 7, getExpenseCardStrings('en-GB'))).toBe('Paid by You');
  });

  it('should label the payer by name when another member paid', () => {
    expect(formatPaidByLabel({ id: 8, name: 'Alice' }, 7, getExpenseCardStrings('en-GB'))).toBe('Paid by Alice');
  });

  it('should render the paid-by line before the title row on the card', () => {
    const paidByIdx = screenSource.indexOf('expense-paid-by-');
    const titleIdx = screenSource.indexOf('expense-title-');
    expect(paidByIdx).toBeGreaterThan(-1);
    expect(paidByIdx).toBeLessThan(titleIdx);
  });
});
