import { describe, it, expect, vi, afterEach } from 'vitest';
import { getExpenseCardStrings, formatPaidByLabel } from '../../i18n/expenseCardStrings';

describe('getExpenseCardStrings', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('should return French strings for fr-FR', () => {
    const s = getExpenseCardStrings('fr-FR');
    expect(s.paidBy('Alice')).toBe('payé par Alice');
    expect(s.you).toBe('vous');
    expect(s.compactView).toBe('Vue compacte');
    expect(s.expandCard).toBe('Afficher les détails');
    expect(s.collapseCard).toBe('Masquer les détails');
  });

  it('should return English strings for en-GB', () => {
    const s = getExpenseCardStrings('en-GB');
    expect(s.paidBy('Alice')).toBe('paid by Alice');
    expect(s.you).toBe('you');
    expect(s.compactView).toBe('Compact view');
  });

  it('should return English when Intl throws', () => {
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => { throw new Error('no intl'); });
    expect(getExpenseCardStrings().you).toBe('you');
  });
});

describe('formatPaidByLabel', () => {
  const en = getExpenseCardStrings('en-GB');
  const fr = getExpenseCardStrings('fr-FR');

  it('should show "you" when the payer is the logged-in user', () => {
    expect(formatPaidByLabel({ id: 1, name: 'Navin' }, 1, en)).toBe('paid by you');
  });

  it('should show the payer name when someone else paid', () => {
    expect(formatPaidByLabel({ id: 2, name: 'Alice' }, 1, en)).toBe('paid by Alice');
  });

  it('should show the payer name when no user is logged in', () => {
    expect(formatPaidByLabel({ id: 2, name: 'Alice' }, undefined, en)).toBe('paid by Alice');
  });

  it('should fall back to Unknown when paidBy is missing', () => {
    expect(formatPaidByLabel(undefined, 1, en)).toBe('paid by Unknown');
    expect(formatPaidByLabel(null, 1, en)).toBe('paid by Unknown');
  });

  it('should fall back to Unknown when the payer name is blank', () => {
    expect(formatPaidByLabel({ id: 2, name: '   ' }, 1, en)).toBe('paid by Unknown');
  });

  it('should localise to French', () => {
    expect(formatPaidByLabel({ id: 1, name: 'Navin' }, 1, fr)).toBe('payé par vous');
    expect(formatPaidByLabel({ id: 2, name: 'Alice' }, 1, fr)).toBe('payé par Alice');
  });
});
