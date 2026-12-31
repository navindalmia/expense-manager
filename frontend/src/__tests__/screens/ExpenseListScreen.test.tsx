/** Characterization of the Group Expenses screen: states, totals, card rows, navigation and refresh. */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, cleanup, waitFor, fireEvent } from '@testing-library/react';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { mockGet, store, focus } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  store: new Map<string, string>(),
  focus: { current: null as null | (() => void) },
}));
vi.mock('../../services/expenseService', () => ({ getGroupExpenses: mockGet }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 1 } }) }));
vi.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => {
    focus.current = cb;
    React.useEffect(cb, [cb]);
  },
}));
vi.mock('../../utils/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: vi.fn(async (k: string) => store.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string) => { store.set(k, v); }),
  },
}));
vi.mock('../../i18n/resolveLocale', () => ({ isFrenchLocale: () => false }));

import ExpenseListScreen from '../../screens/ExpenseListScreen';

const currency = { id: 1, code: 'GBP', label: 'Pound' };
const expense = (id: number, amount: number, payerId: number, extra: object = {}) => ({
  id,
  title: `Expense ${id}`,
  amount,
  currency,
  paidById: payerId,
  paidBy: { id: payerId, name: payerId === 1 ? 'Me' : 'Alice' },
  category: { id: 1, code: 'FOOD', label: 'Food' },
  splitWith: [{ id: 1, name: 'Me' }, { id: 2, name: 'Alice' }],
  splitAmount: [],
  splitPercentage: [],
  splitType: 'EQUAL',
  expenseDate: `2026-01-0${id}`,
  ...extra,
});
const data = () => [expense(1, 30, 1), expense(2, 10, 2, { notes: 'a note' })];
const navigate = vi.fn();
const groupParams = { groupId: 7, groupName: 'Trip', groupCurrencyCode: 'GBP' };
const renderScreen = (): HTMLElement =>
  render(
    React.createElement(ExpenseListScreen, {
      navigation: { navigate },
      route: { params: groupParams },
    } as unknown as React.ComponentProps<typeof ExpenseListScreen>),
  ).container;
const byId = (c: HTMLElement, id: string): Promise<HTMLElement> =>
  waitFor(() => {
    const el = c.querySelector(`[testid="${id}"], [data-testid="${id}"]`);
    if (!el) throw new Error(`missing ${id}`);
    return el as HTMLElement;
  });

describe('ExpenseListScreen', () => {
  beforeEach(() => {
    cleanup();
    mockGet.mockReset();
    navigate.mockClear();
    store.clear();
    mockGet.mockImplementation(async () => data());
  });

  it('should fetch the group once on mount and again on a later focus', async () => {
    const c = renderScreen();
    await byId(c, 'expense-item-1');
    expect(mockGet).toHaveBeenCalledTimes(1);
    expect(mockGet).toHaveBeenCalledWith(7);
    focus.current!();
    await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
  });

  it('should show the error with a retry that refetches', async () => {
    mockGet.mockReset();
    mockGet.mockRejectedValueOnce(new Error('boom'));
    mockGet.mockImplementation(async () => data());
    const c = renderScreen();
    await waitFor(() => expect(c.textContent).toContain('boom'));
    const retry = Array.from(c.querySelectorAll('button, [tabindex="0"]')).pop() as HTMLElement;
    fireEvent.click(retry);
    await byId(c, 'expense-item-1');
  });

  it('should show the empty state and open a new expense from both add buttons', async () => {
    mockGet.mockImplementation(async () => []);
    const c = renderScreen();
    expect((await byId(c, 'empty-state')).textContent).toBe('No expenses yetAdd your first expense to get startedAdd First Expense');
    fireEvent.click(await byId(c, 'empty-state-add-button'));
    fireEvent.click(await byId(c, 'add-expense-button'));
    expect(navigate.mock.calls).toEqual([['EditExpense', groupParams], ['EditExpense', groupParams]]);
    expect(c.querySelector('[testid="compact-view-switch"]')).toBeNull();
  });

  it('should open the editor when a card is pressed', async () => {
    const c = renderScreen();
    fireEvent.click(await byId(c, 'expense-item-2'));
    expect(navigate).toHaveBeenCalledWith('EditExpense', { expenseId: 2, ...groupParams });
  });

  it('should show this-expense and running spend and status when expanded', async () => {
    store.set('expenseList.compactView', 'false');
    const c = renderScreen();
    fireEvent.click(await byId(c, 'expense-item-1').then(() => byId(c, 'header-title')));
    const older = await byId(c, 'expense-details-1');
    expect(older.textContent).toBe('FoodThis ExpenseTotal Till NowSpend:GBP 15.00Spend:GBP 15.00Status:Owed GBP 15.00Status:Owed GBP 15.00');
    const newer = await byId(c, 'expense-details-2');
    expect(newer.textContent).toBe('FoodThis ExpenseTotal Till NowSpend:GBP 5.00Spend:GBP 20.00Status:Owe GBP 5.00Status:Owed GBP 10.00');
    expect((await byId(c, 'expense-notes-2')).textContent).toBe('a note');
  });

  it('should show the summary totals and open Settlement from the expanded card', async () => {
    store.set('expenseList.summaryExpanded', 'true');
    const c = renderScreen();
    const card = await byId(c, 'summary-card');
    expect(card.textContent).toContain('GBP 40.00');
    expect(card.textContent).toContain('GBP 20.00');
    expect(card.textContent).toContain('Owed GBP 10.00');
    fireEvent.click(card);
    expect(navigate).toHaveBeenCalledWith('Settlement', expect.objectContaining({ groupId: 7, groupName: 'Trip', currency }));
    expect((navigate.mock.calls[0][1] as { expenses: unknown[] }).expenses).toHaveLength(2);
  });

  it('should expand the collapsed summary', async () => {
    const c = renderScreen();
    fireEvent.click(await byId(c, 'summary-collapsed-row'));
    await byId(c, 'summary-card');
  });
});
