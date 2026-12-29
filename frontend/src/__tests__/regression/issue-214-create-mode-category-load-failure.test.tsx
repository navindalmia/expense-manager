/**
 * Issue #214 (#5): in CREATE mode a failed category fetch must surface an inline
 * error with Retry (not leave a silent unusable form); EDIT mode still degrades.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, fireEvent, renderHook } from '@testing-library/react';
import EditExpenseScreen from '../../screens/EditExpenseScreen';
import { useExpenseData } from '../../screens/EditExpenseScreen/hooks/useExpenseData';
import { getCategoryLoadStrings } from '../../i18n/categoryLoadStrings';
import type { EditExpenseScreenProps } from '../../types/navigation';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, email: 'alice@test.com', name: 'Alice' } }),
}));
vi.mock('../../services/categoryService', () => ({ getCategories: vi.fn(), createCategory: vi.fn() }));
vi.mock('../../services/labelService', () => ({ getLabels: vi.fn(), createLabel: vi.fn() }));
vi.mock('../../services/themeService', () => ({ getThemes: vi.fn(), createTheme: vi.fn() }));
vi.mock('../../services/groupService', () => ({ getGroup: vi.fn() }));
vi.mock('../../services/expenseService', () => ({
  getExpenseById: vi.fn(),
  createExpense: vi.fn(),
  updateExpense: vi.fn(),
  deleteExpense: vi.fn(),
  suggestExpenses: vi.fn(),
}));

import { getCategories } from '../../services/categoryService';
import { getLabels } from '../../services/labelService';
import { getThemes } from '../../services/themeService';
import { getGroup } from '../../services/groupService';
import { getExpenseById } from '../../services/expenseService';

const members = [{ id: 1, name: 'Alice', email: 'alice@test.com' }];
const GROUP_ID = 5;
const FOOD = { id: 1, code: 'FOOD', label: 'Food' };
const OTHER = { id: 7, code: 'OTHER', label: 'Other' };
const EXPENSE_CATEGORY = { id: 30, code: 'CUSTOM_PADEL', label: 'Padel', isActive: true };

function byTestId(container: HTMLElement, id: string): HTMLElement | null {
  return container.querySelector(`[testid="${id}"]`);
}

function renderScreen(expenseId?: number) {
  const navigation = { goBack: vi.fn(), setOptions: vi.fn() } as unknown as EditExpenseScreenProps['navigation'];
  const route = {
    params: { ...(expenseId ? { expenseId } : {}), groupId: GROUP_ID, groupName: 'G', groupCurrencyCode: 'GBP' },
  } as unknown as EditExpenseScreenProps['route'];
  return render(<EditExpenseScreen navigation={navigation} route={route} />);
}

const label = (c: HTMLElement): string => byTestId(c, 'edit-expense-category-picker-button')?.textContent ?? '';

describe('issue #214: create-mode category load failure', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getLabels).mockResolvedValue([]);
    vi.mocked(getThemes).mockResolvedValue([]);
    vi.mocked(getGroup).mockResolvedValue({ id: GROUP_ID, members } as unknown as Awaited<ReturnType<typeof getGroup>>);
    vi.mocked(getExpenseById).mockResolvedValue({
      id: 42, title: 'Court', amount: 20, currency: { id: 1, code: 'GBP', label: 'GBP' },
      paidById: 1, paidBy: members[0], categoryId: 30, category: EXPENSE_CATEGORY,
      splitType: 'AMOUNT', splitWith: members, splitAmount: [20], splitPercentage: [],
      expenseDate: '2026-04-11T12:00:00Z', createdAt: '2026-04-11T12:00:00Z', settled: false,
    } as unknown as Awaited<ReturnType<typeof getExpenseById>>);
  });

  it('should expose categoriesError in the hook when create-mode fetch fails', async () => {
    vi.mocked(getCategories).mockRejectedValue(new Error('500'));
    const { result } = renderHook(() => useExpenseData(null, GROUP_ID));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.categoriesError).toBe(true);
  });

  it('should show the inline error with Retry in create mode, then restore the list and default to Other on retry', async () => {
    vi.mocked(getCategories).mockRejectedValueOnce(new Error('500'));
    vi.mocked(getCategories).mockResolvedValue([FOOD, OTHER] as Awaited<ReturnType<typeof getCategories>>);
    const { container } = renderScreen();

    await waitFor(() => expect(byTestId(container, 'edit-expense-category-error')).not.toBeNull());
    expect(byTestId(container, 'edit-expense-category-error')?.textContent).toContain(getCategoryLoadStrings().loadFailed);
    expect(label(container)).toContain('Select category');

    fireEvent.click(byTestId(container, 'edit-expense-category-retry-button') as HTMLElement);

    await waitFor(() => expect(label(container)).toContain('Other'));
    expect(byTestId(container, 'edit-expense-category-error')).toBeNull();
  });

  it('should still degrade in edit mode and keep the embedded category without an error banner', async () => {
    vi.mocked(getCategories).mockRejectedValue(new Error('403'));
    const { container } = renderScreen(42);

    await waitFor(() => expect(label(container)).toContain('Padel'));
    expect(byTestId(container, 'edit-expense-category-error')).toBeNull();
  });

  it('should provide French strings', () => {
    expect(getCategoryLoadStrings('fr-FR').retry).not.toBe(getCategoryLoadStrings('en').retry);
  });
});
