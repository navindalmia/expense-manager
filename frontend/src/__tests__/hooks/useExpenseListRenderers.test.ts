import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useExpenseListRenderers } from '../../hooks/useExpenseListRenderers';

const navigate = vi.fn();
const input = {
  navigation: { navigate } as unknown as Parameters<typeof useExpenseListRenderers>[0]['navigation'],
  groupId: 7,
  groupName: 'Trip',
  groupCurrencyCode: 'GBP',
  currentUserId: 1,
  shareOf: () => 0,
  cumulativeById: new Map(),
  isCollapsed: () => true,
  toggleCard: () => {},
};

describe('useExpenseListRenderers', () => {
  it('should open a new expense for the group', () => {
    const { result } = renderHook(() => useExpenseListRenderers(input));
    result.current.addExpense();
    expect(navigate).toHaveBeenCalledWith('EditExpense', { groupId: 7, groupName: 'Trip', groupCurrencyCode: 'GBP' });
  });

  it('should keep the renderers stable while their inputs are unchanged', () => {
    const { result, rerender } = renderHook(() => useExpenseListRenderers(input));
    const first = result.current;
    rerender();
    expect(result.current.renderExpenseItem).toBe(first.renderExpenseItem);
    expect(result.current.renderEmptyState).toBe(first.renderEmptyState);
  });
});
