/**
 * Issue #214 (#5): a category the user picked must stay resolvable for the field
 * label after the on-open refresh replaces the fetched list, a refresh failure
 * must keep the stale list, and a categories fetch failure must not block Edit.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, fireEvent } from '@testing-library/react';
import EditExpenseScreen from '../../screens/EditExpenseScreen';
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

import { getCategories, createCategory } from '../../services/categoryService';
import { getLabels } from '../../services/labelService';
import { getThemes } from '../../services/themeService';
import { getGroup } from '../../services/groupService';
import { getExpenseById, updateExpense } from '../../services/expenseService';

const members = [{ id: 1, name: 'Alice', email: 'alice@test.com' }];
const GROUP_ID = 5;
const FOOD = { id: 1, code: 'FOOD', label: 'Food' };
const OTHER = { id: 7, code: 'OTHER', label: 'Other' };
const FOREIGN_DISABLED = { id: 30, code: 'CUSTOM_PADEL', label: 'Padel', isActive: false };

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

import { renderHook } from '@testing-library/react';
import { useExpenseData } from '../../screens/EditExpenseScreen/hooks/useExpenseData';
import { buildCategoryOptions } from '../../screens/EditExpenseScreen/utils/categoryOptions';

const SQUASH = { id: 40, code: 'CUSTOM_SQUASH', label: 'Squash', isActive: true, isOwn: false };
const EXPENSE_CATEGORY = { id: 30, code: 'CUSTOM_PADEL', label: 'Padel', isActive: true };

function label(container: HTMLElement): string {
  return byTestId(container, 'edit-expense-category-picker-button')?.textContent ?? '';
}

function mockExpense() {
  vi.mocked(getExpenseById).mockResolvedValue({
    id: 42, title: 'Court', amount: 20, currency: { id: 1, code: 'GBP', label: 'GBP' },
    paidById: 1, paidBy: members[0], categoryId: 30, category: EXPENSE_CATEGORY,
    splitType: 'AMOUNT', splitWith: members, splitAmount: [20], splitPercentage: [],
    expenseDate: '2026-04-11T12:00:00Z', createdAt: '2026-04-11T12:00:00Z', settled: false,
  } as unknown as Awaited<ReturnType<typeof getExpenseById>>);
}

describe('issue #214: picked category stays resolvable', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLabels).mockResolvedValue([]);
    vi.mocked(getThemes).mockResolvedValue([]);
    vi.mocked(getGroup).mockResolvedValue({ id: GROUP_ID, members } as unknown as Awaited<ReturnType<typeof getGroup>>);
    mockExpense();
  });

  it('should keep the picked category label when a later refresh drops it from the list', async () => {
    vi.mocked(getCategories)
      .mockResolvedValueOnce([FOOD, OTHER, SQUASH] as Awaited<ReturnType<typeof getCategories>>)
      .mockResolvedValueOnce([FOOD, OTHER, SQUASH] as Awaited<ReturnType<typeof getCategories>>)
      .mockResolvedValue([FOOD, OTHER] as Awaited<ReturnType<typeof getCategories>>);
    const { container } = renderScreen(42);
    await waitFor(() => expect(label(container)).toContain('Padel'));

    fireEvent.click(byTestId(container, 'edit-expense-category-picker-button') as HTMLElement);
    await waitFor(() => expect(byTestId(container, 'edit-expense-category-option-40')).not.toBeNull());
    fireEvent.click(byTestId(container, 'edit-expense-category-option-40') as HTMLElement);
    await waitFor(() => expect(label(container)).toContain('Squash'));

    fireEvent.click(byTestId(container, 'edit-expense-category-picker-button') as HTMLElement);
    await waitFor(() => expect(vi.mocked(getCategories).mock.calls.length).toBeGreaterThanOrEqual(3));
    await waitFor(() => expect(byTestId(container, 'edit-expense-category-option-40')).toBeNull());

    expect(label(container)).toContain('Squash');
  });

  it('should keep the stale list and the expense category when the on-open refresh rejects', async () => {
    vi.mocked(getCategories)
      .mockResolvedValueOnce([FOOD, OTHER] as Awaited<ReturnType<typeof getCategories>>)
      .mockRejectedValue(new Error('boom'));
    const { container } = renderScreen(42);
    await waitFor(() => expect(label(container)).toContain('Padel'));

    fireEvent.click(byTestId(container, 'edit-expense-category-picker-button') as HTMLElement);
    await waitFor(() => expect(getCategories).toHaveBeenCalledTimes(2));

    expect(byTestId(container, 'edit-expense-category-option-1')).not.toBeNull();
    expect(label(container)).toContain('Padel');
  });
});

describe('issue #214: useExpenseData when the categories fetch fails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLabels).mockResolvedValue([]);
    vi.mocked(getThemes).mockResolvedValue([]);
    vi.mocked(getGroup).mockResolvedValue({ id: GROUP_ID, members } as unknown as Awaited<ReturnType<typeof getGroup>>);
    mockExpense();
  });

  it('should still load the expense with an empty category list instead of failing the screen', async () => {
    vi.mocked(getCategories).mockRejectedValue(new Error('403'));

    const { result } = renderHook(() => useExpenseData(42, GROUP_ID));

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.expense?.category).toEqual(EXPENSE_CATEGORY);
    expect(result.current.categories).toEqual([]);
  });

  it('should render the expense\'s own category label on the Edit screen', async () => {
    vi.mocked(getCategories).mockRejectedValue(new Error('403'));
    const { container } = renderScreen(42);

    await waitFor(() => expect(label(container)).toContain('Padel'));
  });
});

describe('issue #214: buildCategoryOptions retained categories', () => {
  it('should resolve a retained id that is no longer in the fetched list', () => {
    const { displayCategories, pickerCategories } = buildCategoryOptions([FOOD], [], null, [SQUASH]);

    expect(displayCategories.some((c) => c.id === 40)).toBe(true);
    expect(pickerCategories.some((c) => c.id === 40)).toBe(false);
  });

  it('should resolve an id hidden by name de-dup without listing a second row', () => {
    const twin = { id: 99, code: 'FOOD_TWIN', label: ' food ', isActive: true };
    const { displayCategories, pickerCategories } = buildCategoryOptions([FOOD], [], null, [twin]);

    expect(displayCategories.find((c) => c.id === 99)?.label).toBe(' food ');
    expect(pickerCategories.map((c) => c.id)).toEqual([1]);
  });
});
