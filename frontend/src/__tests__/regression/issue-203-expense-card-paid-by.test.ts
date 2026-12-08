/**
 * Regression for issue #203: expense cards on the Group Expenses screen did
 * not show who paid. Renders the real ExpenseListScreen and checks each card
 * shows "paid by <name>" (or "paid by you") directly below the amount, and
 * that the card's screen-reader label includes it. Also covers the
 * collapsible middle rows (per-card chevron and the "Compact view" switch).
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, cleanup, waitFor, fireEvent } from '@testing-library/react';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { mockGetGroupExpenses } = vi.hoisted(() => ({ mockGetGroupExpenses: vi.fn() }));
vi.mock('../../services/expenseService', () => ({ getGroupExpenses: mockGetGroupExpenses }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1, name: 'Me' } }) }));
vi.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
}));
vi.mock('../../utils/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));
const { store } = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (k: string) => store.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => { store.set(k, v); }),
  },
}));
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

const mockNavigate = vi.fn();
const renderScreen = (): HTMLElement =>
  render(
    React.createElement(ExpenseListScreen, {
      navigation: { navigate: mockNavigate, setOptions: vi.fn(), addListener: vi.fn(() => vi.fn()) },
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
    store.clear();
    mockNavigate.mockClear();
    mockGetGroupExpenses.mockResolvedValue([expense(1, 1, 'Me'), expense(2, 2, 'Alice')]);
  });

  it('should show "paid by you" when the logged-in user paid', async () => {
    const c = renderScreen();
    expect((await byId(c, 'expense-paid-by-1')).textContent).toBe('paid by you');
  });

  it('should show the payer name when another member paid', async () => {
    const c = renderScreen();
    expect((await byId(c, 'expense-paid-by-2')).textContent).toBe('paid by Alice');
  });

  it('should render the paid-by line directly below the amount, not above the title', async () => {
    const c = renderScreen();
    const paidBy = await byId(c, 'expense-paid-by-2');
    const title = await byId(c, 'expense-title-2');
    const amount = await byId(c, 'expense-amount-2');
    expect(amount.nextElementSibling).toBe(paidBy);
    expect(title.compareDocumentPosition(paidBy) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('should show the middle rows by default and hide them when the card chevron is tapped', async () => {
    const c = renderScreen();
    await byId(c, 'expense-details-2');
    const toggle = await byId(c, 'expense-toggle-2');
    expect(toggle.getAttribute('accessibilitylabel')).toBe('Hide details');
    fireEvent.click(toggle);
    await waitFor(() => expect(c.querySelector('[testid="expense-details-2"]')).toBeNull());
    expect(mockNavigate).not.toHaveBeenCalled();
    expect((await byId(c, 'expense-toggle-2')).getAttribute('accessibilitylabel')).toBe('Show details');
    expect(c.querySelector('[testid="expense-details-1"]')).not.toBeNull();
    expect(c.querySelector('[testid="expense-your-share-2"]')).not.toBeNull();
  });

  it('should collapse every card when Compact view is switched on', async () => {
    const c = renderScreen();
    fireEvent.click(await byId(c, 'compact-view-switch'));
    await waitFor(() => expect(c.querySelector('[testid^="expense-details-"]')).toBeNull());
    expect(store.get('expenseList.compactView')).toBe('true');
  });

  it('should include the payer in the card accessibility label', async () => {
    const c = renderScreen();
    const card = await byId(c, 'expense-item-2');
    expect(card.getAttribute('accessibilitylabel')).toMatch(/^paid by Alice, Expense 2/);
  });
});
