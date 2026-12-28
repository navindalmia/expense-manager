/**
 * Issue #214: a same-named own category hides another row in the de-duplicated
 * list. Add Expense must still default to "Other", and an expense on a hidden
 * twin must keep its row (ticked, and unchanged when tapped).
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, fireEvent } from '@testing-library/react';
import EditExpenseScreen from '../../screens/EditExpenseScreen';
import { buildCategoryOptions } from '../../screens/EditExpenseScreen/utils/categoryOptions';
import type { EditExpenseScreenProps } from '../../types/navigation';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, email: 'bob@test.com', name: 'Bob' } }),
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
import { getExpenseById } from '../../services/expenseService';

const members = [{ id: 1, name: 'Bob', email: 'bob@test.com' }];
const FOOD = { id: 1, code: 'FOOD', label: 'Food' };
const OWN_OTHER = { id: 50, code: 'CUSTOM_OTHER', label: ' other ', isActive: true };
const THEIR_PADEL = { id: 30, code: 'CUSTOM_PADEL_A', label: 'Padel', isActive: true };
const OWN_PADEL = { id: 40, code: 'CUSTOM_PADEL_B', label: 'padel', isActive: true };

function byTestId(container: HTMLElement, id: string): HTMLElement | null {
  return container.querySelector(`[testid="${id}"]`);
}

const click = (container: HTMLElement, id: string): boolean => fireEvent.click(byTestId(container, id) as HTMLElement);

const categoryLabel = (container: HTMLElement): string =>
  byTestId(container, 'edit-expense-category-picker-button')?.textContent ?? '';

function renderScreen(expenseId?: number): HTMLElement {
  const navigation = { goBack: vi.fn(), setOptions: vi.fn() } as unknown as EditExpenseScreenProps['navigation'];
  const route = {
    params: { ...(expenseId ? { expenseId } : {}), groupId: 5, groupName: 'G', groupCurrencyCode: 'GBP' },
  } as unknown as EditExpenseScreenProps['route'];
  return render(<EditExpenseScreen navigation={navigation} route={route} />).container;
}

const mockList = (categories: Awaited<ReturnType<typeof getCategories>>): void => {
  vi.mocked(getCategories).mockResolvedValue(categories);
};

describe('issue #214: same-named categories', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLabels).mockResolvedValue([]);
    vi.mocked(getThemes).mockResolvedValue([]);
    vi.mocked(getGroup).mockResolvedValue({ id: 5, members } as unknown as Awaited<ReturnType<typeof getGroup>>);
    vi.mocked(getExpenseById).mockResolvedValue({
      id: 42, title: 'Court', amount: 20, currency: { id: 1, code: 'GBP', label: 'GBP' },
      paidById: 1, paidBy: members[0], categoryId: THEIR_PADEL.id, category: THEIR_PADEL,
      splitType: 'EQUAL', splitWith: members, splitAmount: [], splitPercentage: [],
      expenseDate: '2026-04-11T12:00:00Z', createdAt: '2026-04-11T12:00:00Z', settled: false,
    } as unknown as Awaited<ReturnType<typeof getExpenseById>>);
  });

  it('should default a new expense to the own "other" that hides the built-in one', async () => {
    mockList([FOOD, OWN_OTHER]);

    const container = renderScreen();

    await waitFor(() => expect(categoryLabel(container)).toContain('other'));
  });

  it('should tick the current category in place of its same-named twin and keep it when tapped', async () => {
    mockList([FOOD, OWN_PADEL]);
    const container = renderScreen(42);
    await waitFor(() => expect(categoryLabel(container)).toContain('Padel'));

    click(container, 'edit-expense-category-picker-button');

    expect(byTestId(container, 'edit-expense-category-option-40')).toBeNull();
    expect(byTestId(container, 'edit-expense-category-option-30-selected-mark')).not.toBeNull();
    click(container, 'edit-expense-category-option-30');
    expect(categoryLabel(container)).toContain('Padel');
  });

  it('should keep the current row when its own name is typed into "Add new"', async () => {
    mockList([FOOD, OWN_PADEL]);
    vi.mocked(createCategory).mockResolvedValue(OWN_PADEL);
    const container = renderScreen(42);
    await waitFor(() => expect(categoryLabel(container)).toContain('Padel'));

    click(container, 'edit-expense-category-picker-button');
    click(container, 'edit-expense-category-add-new-button');
    fireEvent.change(byTestId(container, 'edit-expense-category-create-input') as HTMLElement, { target: { value: 'PADEL' } });
    click(container, 'edit-expense-category-create-submit-button');
    await waitFor(() => expect(byTestId(container, 'edit-expense-category-create-input')).toBeNull());

    click(container, 'edit-expense-category-picker-button');
    expect(byTestId(container, 'edit-expense-category-option-30-selected-mark')).not.toBeNull();
    expect(createCategory).not.toHaveBeenCalled();
  });

  it('should not offer a disabled current category in place of its twin', () => {
    const { pickerCategories } = buildCategoryOptions([FOOD, OWN_PADEL], [], { ...THEIR_PADEL, isActive: false });

    expect(pickerCategories.map((c) => c.id)).toEqual([1, 40]);
  });
});
