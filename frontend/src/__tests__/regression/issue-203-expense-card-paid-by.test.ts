/**
 * Regression for issue #203: expense cards on the Group Expenses screen did
 * not show who paid. Renders the real ExpenseListScreen and checks each card
 * shows "Paid by <name>" (or "Paid by You") above the title, and that the
 * card's screen-reader label includes it.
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
vi.mock('../../i18n/resolveLocale', () => ({ isFrenchLocale: () => false }));

import ExpenseListScreen from '../../screens/ExpenseListScreen';

const expense = (id: number, payerId: number, payerName: string) => ({
  id,
  title: `Expense ${id}`,
  amount: 30,
  currency: { id: 1, code: 'GBP', label: 'Pound' },
  paidById: payerId,
  paidBy: { id: payerId, name: payerName, email: `${payerId}@x.com` },
  categoryId: 1,
  category: { id: 1, code: 'FOOD', label: 'Food' },
  splitWith: [{ id: 1, name: 'Me', email: '1@x.com' }, { id: 2, name: 'Alice', email: '2@x.com' }],
  splitAmount: [],
  splitPercentage: [],
  splitType: 'EQUAL',
  expenseDate: `2026-01-0${id}`,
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

const byId = (c: HTMLElement, id: string): Promise<HTMLElement> =>
  waitFor(() => {
    const el = c.querySelector(`[testid="${id}"]`);
    if (!el) throw new Error(`missing ${id}`);
    return el as HTMLElement;
  });

describe('issue #203 expense card shows who paid', () => {
  beforeEach(() => {
    cleanup();
    mockGetGroupExpenses.mockReset();
    mockGetGroupExpenses.mockResolvedValue([expense(1, 1, 'Me'), expense(2, 2, 'Alice')]);
  });

  it('should show "Paid by You" when the logged-in user paid', async () => {
    const c = renderScreen();
    expect((await byId(c, 'expense-paid-by-1')).textContent).toBe('Paid by You');
  });

  it('should show the payer name when another member paid', async () => {
    const c = renderScreen();
    expect((await byId(c, 'expense-paid-by-2')).textContent).toBe('Paid by Alice');
  });

  it('should render the paid-by line above the title on the card', async () => {
    const c = renderScreen();
    const paidBy = await byId(c, 'expense-paid-by-2');
    const title = await byId(c, 'expense-title-2');
    expect(paidBy.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('should include the payer in the card accessibility label', async () => {
    const c = renderScreen();
    const card = await byId(c, 'expense-item-2');
    expect(card.getAttribute('accessibilitylabel')).toMatch(/^Paid by Alice, Expense 2/);
  });
});
