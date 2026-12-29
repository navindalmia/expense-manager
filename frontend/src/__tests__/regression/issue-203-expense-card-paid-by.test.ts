/**
 * Regression for issue #203: expense cards on the Group Expenses screen did
 * not show who paid. Renders the real ExpenseListScreen and checks each card
 * shows "Paid by <name>" (or "Paid by you") on the last card line
 * (left of "Your share"), and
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

  it('should show "Paid by you" when the logged-in user paid', async () => {
    const c = renderScreen();
    expect((await byId(c, 'expense-paid-by-label-1')).textContent).toBe('Paid by');
    expect((await byId(c, 'expense-paid-by-name-1')).textContent).toBe('you');
  });

  it('should show the payer name when another member paid', async () => {
    const c = renderScreen();
    expect((await byId(c, 'expense-paid-by-label-2')).textContent).toBe('Paid by');
    expect((await byId(c, 'expense-paid-by-name-2')).textContent).toBe('Alice');
  });

  it('should style paid-by as the shared grey pill on the label only (name plain) and truncates and never pushes "Your share" off', async () => {
    const { styles, pillStyle } = await import('../../screens/ExpenseListScreen.styles');
    expect(styles.paidByLabel.backgroundColor).toBe('#f0f0f0');
    expect(styles.paidByLabel.paddingHorizontal).toBe(8);
    expect(styles.paidByLabel.paddingVertical).toBe(2);
    expect(styles.paidByLabel.borderRadius).toBe(4);
    expect(styles.paidByName).not.toHaveProperty('backgroundColor');
    expect(styles.paidByName.flexShrink).toBe(1);
    expect(styles.paidByName.fontWeight).toBe('600');
    expect(styles.paidByName.color).toBe('#444');
    expect(styles.paidByGroup.flexShrink).toBe(1);
    expect(styles.expenseCategory.backgroundColor).toBe(pillStyle.backgroundColor);
    expect(styles.yourShareText.flexShrink).toBe(0);
  });

  it('should render paid-by on the last line, left of "Your share", with the category hidden while collapsed', async () => {
    const c = renderScreen();
    const row = await byId(c, 'expense-share-row-2');
    const paidBy = await byId(c, 'expense-paid-by-2');
    const share = await byId(c, 'expense-share-label-2');
    expect(paidBy.parentElement).toBe(row);
    expect(share.parentElement).toBe(row);
    expect(paidBy.nextElementSibling).toBe(share);
    expect(share.textContent).toMatch(/^Your share:\s*GBP 15\.00$/);
    expect((await byId(c, 'expense-paid-by-name-2')).getAttribute('numberoflines')).toBe('1');
    expect(row.contains(await byId(c, 'expense-toggle-2'))).toBe(false);
    // Visible while the card is collapsed.
    expect(c.querySelector('[testid="expense-details-2"]')).toBeNull();
    // Category is part of the collapsible middle area: hidden when collapsed.
    expect(c.querySelector('[testid="expense-category-2"]')).toBeNull();
    // The chevron sits next to the amount, as its sibling (not inside the amount text).
    const amount = await byId(c, 'expense-amount-2');
    expect((await byId(c, 'expense-toggle-2')).previousElementSibling).toBe(amount);
    expect(amount.contains(await byId(c, 'expense-toggle-2'))).toBe(false);
  });

  it('should give the chevron a touch area of at least 44x44', async () => {
    const { styles } = await import('../../screens/ExpenseListScreen.styles');
    expect(styles.cardToggle.minWidth).toBeGreaterThanOrEqual(44);
    expect(styles.cardToggle.minHeight).toBeGreaterThanOrEqual(44);
  });

  it('should hide the middle rows by default and show them when the card chevron is tapped', async () => {
    const c = renderScreen();
    const toggle = await byId(c, 'expense-toggle-2');
    expect(c.querySelector('[testid="expense-details-2"]')).toBeNull();
    expect(toggle.getAttribute('accessibilitylabel')).toBe('Show details');
    fireEvent.click(toggle);
    const details = await byId(c, 'expense-details-2');
    expect((await byId(c, 'expense-category-2')).textContent).toBe('Food');
    expect(details.contains(await byId(c, 'expense-category-2'))).toBe(true);
    expect(mockNavigate).not.toHaveBeenCalled();
    expect((await byId(c, 'expense-toggle-2')).getAttribute('accessibilitylabel')).toBe('Hide details');
    expect(c.querySelector('[testid="expense-details-1"]')).toBeNull();
  });

  it('should expand every card when Compact view is switched off, and collapse them when switched back on', async () => {
    const c = renderScreen();
    await byId(c, 'expense-toggle-1');
    fireEvent.click(await byId(c, 'compact-view-switch'));
    await byId(c, 'expense-details-1');
    await byId(c, 'expense-details-2');
    expect(store.get('expenseList.compactView')).toBe('false');
    fireEvent.click(await byId(c, 'compact-view-switch'));
    await waitFor(() => expect(c.querySelector('[testid^="expense-details-"]')).toBeNull());
    expect(store.get('expenseList.compactView')).toBe('true');
  });

  it('should keep cards expanded when the saved preference is expanded', async () => {
    store.set('expenseList.compactView', 'false');
    const c = renderScreen();
    await byId(c, 'expense-details-2');
  });

  it('should include the payer in the card accessibility label', async () => {
    const c = renderScreen();
    const card = await byId(c, 'expense-item-2');
    expect(card.getAttribute('accessibilitylabel')).toMatch(/^Paid by Alice, Expense 2/);
  });

  it('should toggle details from the toggleDetails accessibility action', async () => {
    const c = renderScreen();
    const card = await byId(c, 'expense-item-2');
    expect(c.querySelector('[testid="expense-details-2"]')).toBeNull();
    const props = Object.keys(card).find((k) => k.startsWith('__reactProps'));
    const onAction = props ? (card as unknown as Record<string, { onAccessibilityAction?: (e: unknown) => void }>)[props]?.onAccessibilityAction : undefined;
    if (!onAction) throw new Error('onAccessibilityAction not reachable');
    onAction({ nativeEvent: { actionName: 'toggleDetails' } });
    await byId(c, 'expense-details-2');
  });

  it('should start with the summary card collapsed to a one-line balance with a 44x44 chevron', async () => {
    const c = renderScreen();
    const row = await byId(c, 'summary-collapsed-row');
    expect(row.textContent).toContain('Balance');
    expect(row.textContent).toContain('GBP 0.00');
    expect(c.querySelector('[testid="summary-card"]')).toBeNull();
    expect(c.textContent).not.toContain('settlement breakdown');
    const { styles } = await import('../../screens/ExpenseListScreen.styles');
    expect(styles.summaryToggle.minWidth).toBeGreaterThanOrEqual(44);
    expect(styles.summaryToggle.minHeight).toBeGreaterThanOrEqual(44);
  });

  it('should expand the summary from the collapsed line, keep the settlement link, persist, and collapse again', async () => {
    const c = renderScreen();
    fireEvent.click(await byId(c, 'summary-collapsed-row'));
    const card = await byId(c, 'summary-card');
    expect(card.textContent).toContain('Tap to see settlement breakdown');
    expect(store.get('expenseList.summaryExpanded')).toBe('true');
    fireEvent.click(card);
    expect(mockNavigate).toHaveBeenCalledWith('Settlement', expect.objectContaining({ groupId: 1 }));
    fireEvent.click(await byId(c, 'summary-toggle'));
    await byId(c, 'summary-card-collapsed');
    expect(store.get('expenseList.summaryExpanded')).toBe('false');
  });

  it('should open expanded when the saved summary preference is expanded', async () => {
    store.set('expenseList.summaryExpanded', 'true');
    const c = renderScreen();
    await byId(c, 'summary-card');
  });
});
