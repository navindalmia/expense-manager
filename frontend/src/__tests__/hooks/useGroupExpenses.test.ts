import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { mockGet, focus } = vi.hoisted(() => ({ mockGet: vi.fn(), focus: { current: (): void => {} } }));
vi.mock('../../services/expenseService', () => ({ getGroupExpenses: mockGet }));
vi.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => {
    focus.current = cb;
    React.useEffect(cb, [cb]);
  },
}));
vi.mock('../../utils/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));

import { useGroupExpenses } from '../../hooks/useGroupExpenses';

const rows = () => [
  { id: 1, expenseDate: '2026-01-01', currency: { code: 'EUR' } },
  { id: 2, expenseDate: '2026-01-02', currency: { code: 'JPY' } },
];

describe('useGroupExpenses', () => {
  beforeEach(() => {
    mockGet.mockReset();
    mockGet.mockImplementation(async () => rows());
  });

  it('should load once on mount, newest first, taking the currency from the newest', async () => {
    const { result } = renderHook(() => useGroupExpenses(5));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.expenses.map((e) => e.id)).toEqual([2, 1]);
    expect(result.current.currencyPreference).toBe('JPY');
    expect(mockGet.mock.calls).toEqual([[5]]);
  });

  it('should reload on a later focus', async () => {
    const { result } = renderHook(() => useGroupExpenses(5));
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => focus.current());
    expect(mockGet).toHaveBeenCalledTimes(2);
  });

  it('should report a failed load and recover on refresh', async () => {
    mockGet.mockRejectedValueOnce(new Error('down'));
    const { result } = renderHook(() => useGroupExpenses(5));
    await waitFor(() => expect(result.current.error).toBe('down'));
    await act(async () => result.current.handleRefresh());
    expect(result.current).toMatchObject({ error: null, refreshing: false });
    expect(result.current.expenses).toHaveLength(2);
  });
});
