/**
 * Regression for issue #203: the Group Expenses list repeated a date on every
 * card. Expenses are now grouped under one plain date header per calendar day
 * (e.g. "12 Dec 2026", never "Today"), and the per-card date line is gone.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, cleanup, waitFor } from '@testing-library/react';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { mockGetGroupExpenses } = vi.hoisted(() => ({ mockGetGroupExpenses: vi.fn() }));
vi.mock('../../services/expenseService', () => ({ getGroupExpenses: mockGetGroupExpenses }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, name: 'Me' } }) }));
vi.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
}));
vi.mock('../../utils/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: vi.fn(async () => null), setItem: vi.fn(async () => undefined) },
}));
vi.mock('../../i18n/resolveLocale', () => ({ isFrenchLocale: () => false }));

import ExpenseListScreen from '../../screens/ExpenseListScreen';

const expense = (id: number, expenseDate: string) => ({
  id,
  title: `Expense ${id}`,
  amount: 10,
  currency: { id: 1, code: 'GBP', label: 'Pound' },
  paidById: 1,
  paidBy: { id: 1, name: 'Me', email: 'me@x.com' },
  categoryId: 1,
  category: { id: 1, code: 'FOOD', label: 'Food' },
  splitWith: [{ id: 1, name: 'Me', email: 'me@x.com' }],
  splitAmount: [],
  splitPercentage: [],
  splitType: 'EQUAL',
  expenseDate,
  createdAt: '2026-01-01',
  settled: false,
});

const renderScreen = (): HTMLElement =>
  render(
    React.createElement(ExpenseListScreen, {
      navigation: { navigate: vi.fn(), setOptions: vi.fn(), addListener: vi.fn(() => vi.fn()) },
      route: { params: { groupId: 1, groupName: 'Trip', groupCurrencyCode: 'GBP' } },
    } as unknown as React.ComponentProps<typeof ExpenseListScreen>),
  ).container;

describe('issue #203 expense list date headers', () => {
  beforeEach(() => {
    cleanup();
    mockGetGroupExpenses.mockReset();
    mockGetGroupExpenses.mockResolvedValue([
      expense(1, '2026-12-11T10:00:00'),
      expense(2, '2026-12-12T09:00:00'),
      expense(3, '2026-12-12T18:00:00'),
    ]);
  });

  it('should render one plain date header per day, newest first', async () => {
    const c = renderScreen();
    await waitFor(() => expect(c.querySelectorAll('[testid^="date-header-"]').length).toBe(2));
    const headers = Array.from(c.querySelectorAll('[testid^="date-header-"]')).map((h) => h.textContent);
    expect(headers).toEqual(['12 Dec 2026', '11 Dec 2026']);
  });

  it('should not render a per-card date line', async () => {
    const c = renderScreen();
    await waitFor(() => expect(c.querySelector('[testid="expense-title-1"]')).not.toBeNull());
    expect(c.querySelector('[testid^="expense-date-"]')).toBeNull();
  });
});
