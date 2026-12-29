/**
 * Regression for issue #203 (summary card review fixes): the expanded summary
 * is localised, its balance sign/colour/label/amount derive from one 2dp-rounded
 * value (no float-noise "Owe GBP 0.00"), the chevron never opens Settlement, it
 * exposes a toggleSummary accessibility action, and the collapsed row fills the strip.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, cleanup, waitFor, fireEvent, act } from '@testing-library/react';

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
vi.mock('../../i18n/resolveLocale', () => ({ isFrenchLocale: (l?: string) => !!l && l.startsWith('fr') }));

import ExpenseListScreen from '../../screens/ExpenseListScreen';
import { formatBalance, getExpenseCardStrings } from '../../i18n/expenseCardStrings';

const expense = (id: number, amount: number, payerId: number, splitIds: number[]) => ({
  id,
  title: `Expense ${id}`,
  amount,
  currency: { id: 1, code: 'GBP', label: 'Pound' },
  paidById: payerId,
  paidBy: { id: payerId, name: payerId === 1 ? 'Me' : 'Alice', email: `${payerId}@x.com` },
  categoryId: 1,
  category: { id: 1, code: 'FOOD', label: 'Food' },
  splitWith: splitIds.map((i) => ({ id: i, name: i === 1 ? 'Me' : 'Alice', email: `${i}@x.com` })),
  splitAmount: [],
  splitPercentage: [],
  splitType: 'EQUAL',
  expenseDate: '2026-01-01',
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

const rgb = (el: HTMLElement): string => getComputedStyle(el).color;

describe('issue #203 summary card review fixes', () => {
  beforeEach(() => {
    cleanup();
    mockGetGroupExpenses.mockReset();
    store.clear();
    mockNavigate.mockClear();
  });

  it('should show exactly "Owed GBP 10.00" when the user is clearly owed', async () => {
    mockGetGroupExpenses.mockResolvedValue([expense(1, 20, 1, [1, 2])]);
    const row = await byId(renderScreen(), 'summary-collapsed-row');
    expect(row.textContent).toContain('Owed GBP 10.00');
  });

  it('should show exactly "Owe GBP 5.00" when the user clearly owes', async () => {
    mockGetGroupExpenses.mockResolvedValue([expense(1, 10, 2, [1, 2])]);
    const row = await byId(renderScreen(), 'summary-collapsed-row');
    expect(row.textContent).toContain('Owe GBP 5.00');
    expect(row.textContent).not.toContain('Owed');
  });

  it('should show a neutral "GBP 0.00" with no Owe/Owed label when the balance is exactly zero', async () => {
    mockGetGroupExpenses.mockResolvedValue([expense(1, 30, 1, [1])]);
    const c = renderScreen();
    const row = await byId(c, 'summary-collapsed-row');
    expect(row.textContent).toContain('GBP 0.00');
    expect(row.textContent).not.toMatch(/Owe/);
    expect(row.getAttribute('accessibilitylabel')).not.toMatch(/Owe/);
  });

  it('should keep the expanded card in agreement with the collapsed label', async () => {
    store.set('expenseList.summaryExpanded', 'true');
    mockGetGroupExpenses.mockResolvedValue([expense(1, 10, 2, [1, 2])]);
    const card = await byId(renderScreen(), 'summary-card');
    expect(card.textContent).toContain('Owe GBP 5.00');
    expect(card.getAttribute('accessibilitylabel')).toBe('Total: GBP 10.00, Your share: GBP 5.00, Balance: Owe GBP 5.00');
  });

  it('should render the expanded card headings from the string table', async () => {
    store.set('expenseList.summaryExpanded', 'true');
    mockGetGroupExpenses.mockResolvedValue([expense(1, 10, 2, [1, 2])]);
    const card = await byId(renderScreen(), 'summary-card');
    const en = getExpenseCardStrings('en');
    for (const s of [en.total, en.myPersonal, en.balance, en.settlementLink]) expect(card.textContent).toContain(s);
  });

  it('should localise the expanded card strings in French', () => {
    const fr = getExpenseCardStrings('fr');
    expect(fr.myPersonal).not.toBe('My Personal');
    expect(fr.settlementLink).not.toContain('settlement');
    expect(fr.summaryA11y('a', 'b', 'c')).not.toContain('Your share');
  });

  it('should not navigate to Settlement when the expanded summary chevron is tapped', async () => {
    store.set('expenseList.summaryExpanded', 'true');
    mockGetGroupExpenses.mockResolvedValue([expense(1, 10, 2, [1, 2])]);
    const c = renderScreen();
    fireEvent.click(await byId(c, 'summary-toggle'));
    await byId(c, 'summary-card-collapsed');
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('should collapse the summary from the toggleSummary accessibility action', async () => {
    store.set('expenseList.summaryExpanded', 'true');
    mockGetGroupExpenses.mockResolvedValue([expense(1, 10, 2, [1, 2])]);
    const c = renderScreen();
    const card = await byId(c, 'summary-card');
    const props = Object.keys(card).find((k) => k.startsWith('__reactProps'));
    const rec = props ? (card as unknown as Record<string, { onAccessibilityAction?: (e: unknown) => void; accessibilityActions?: Array<{ name: string; label: string }> }>)[props] : undefined;
    if (!rec?.onAccessibilityAction) throw new Error('onAccessibilityAction not reachable');
    expect(rec.accessibilityActions).toEqual([{ name: 'toggleSummary', label: 'Hide summary' }]);
    act(() => rec.onAccessibilityAction!({ nativeEvent: { actionName: 'toggleSummary' } }));
    await byId(c, 'summary-card-collapsed');
  });

  it('should make the collapsed main row fill the 44pt strip and let the amount shrink', async () => {
    const { styles } = await import('../../screens/ExpenseListScreen.styles');
    expect(styles.summaryCollapsedMain.alignSelf).toBe('stretch');
    expect(styles.summaryCollapsedMain.minHeight).toBeGreaterThanOrEqual(44);
    mockGetGroupExpenses.mockResolvedValue([expense(1, 20, 1, [1, 2])]);
    const row = await byId(renderScreen(), 'summary-collapsed-row');
    expect(row.textContent).toContain('GBP');
    expect(row.querySelectorAll('[numberoflines="1"]').length).toBeGreaterThan(0);
  });
});

describe('formatBalance', () => {
  const en = getExpenseCardStrings('en');
  it.each([
    [0, '', '#6c757d'],
    [0.3 - (0.1 + 0.2), '', '#6c757d'],
    [-0.004, '', '#6c757d'],
    [10, 'Owed', '#28a745'],
    [-5, 'Owe', '#dc3545'],
  ])('should classify %s as label "%s"', (value, label, color) => {
    const v = formatBalance(value, 'GBP', en);
    expect(v.label).toBe(label);
    expect(v.color).toBe(color);
  });
  it('should format the amount from the rounded value', () => {
    expect(formatBalance(-0.004, 'GBP', en).amount).toBe('GBP 0.00');
    expect(formatBalance(-5, 'GBP', en).amount).toBe('GBP 5.00');
  });
});
