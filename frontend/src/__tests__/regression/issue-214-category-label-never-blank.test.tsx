/**
 * Issue #214: opening an expense whose category is not in the picker list
 * (another member's, or since disabled) showed "Select category..." because the
 * label was looked up only in GET /categories. The expense's own category must
 * always be displayed, and the picker must request the group's category set.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

describe('issue #214: category label is never blank', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCategories).mockResolvedValue([FOOD, OTHER] as Awaited<ReturnType<typeof getCategories>>);
    vi.mocked(getLabels).mockResolvedValue([]);
    vi.mocked(getThemes).mockResolvedValue([]);
    vi.mocked(getGroup).mockResolvedValue({ id: GROUP_ID, members } as unknown as Awaited<ReturnType<typeof getGroup>>);
    vi.mocked(getExpenseById).mockResolvedValue({
      id: 42, title: 'Court', amount: 20, currency: { id: 1, code: 'GBP', label: 'GBP' },
      paidById: 1, paidBy: members[0], categoryId: 30, category: FOREIGN_DISABLED,
      splitType: 'AMOUNT', splitWith: members, splitAmount: [20], splitPercentage: [],
      expenseDate: '2026-04-11T12:00:00Z', createdAt: '2026-04-11T12:00:00Z', settled: false,
    } as unknown as Awaited<ReturnType<typeof getExpenseById>>);
    vi.mocked(updateExpense).mockResolvedValue({ id: 42 } as Awaited<ReturnType<typeof updateExpense>>);
  });

  it('should show the expense\'s own category label when it is not in the fetched list', async () => {
    const { container } = renderScreen(42);

    await waitFor(() =>
      expect(byTestId(container, 'edit-expense-category-picker-button')?.textContent).toContain('Padel')
    );
    expect(byTestId(container, 'edit-expense-category-picker-button')?.textContent).not.toContain('Select category');
  });

  it('should request the group\'s category set', async () => {
    renderScreen(42);

    await waitFor(() => expect(getCategories).toHaveBeenCalledWith(GROUP_ID));
  });

  it('should not offer a disabled current category as a new pick', async () => {
    const { container } = renderScreen(42);
    await waitFor(() =>
      expect(byTestId(container, 'edit-expense-category-picker-button')?.textContent).toContain('Padel')
    );

    fireEvent.click(byTestId(container, 'edit-expense-category-picker-button') as HTMLElement);

    expect(byTestId(container, 'edit-expense-category-option-1')).not.toBeNull();
    expect(byTestId(container, 'edit-expense-category-option-30')).toBeNull();
  });

  it('should keep sending the unchanged category id on save', async () => {
    const { container } = renderScreen(42);
    await waitFor(() =>
      expect(byTestId(container, 'edit-expense-category-picker-button')?.textContent).toContain('Padel')
    );

    fireEvent.click(byTestId(container, 'edit-expense-save-button') as HTMLElement);

    await waitFor(() => expect(updateExpense).toHaveBeenCalled());
    expect(vi.mocked(updateExpense).mock.calls[0][1].categoryId).toBe(30);
  });

  it('should reuse an existing row returned by create without listing it twice', async () => {
    const user = userEvent.setup();
    vi.mocked(createCategory).mockResolvedValue({ id: 1, code: 'FOOD', label: 'Food' } as Awaited<ReturnType<typeof createCategory>>);
    const { container } = renderScreen(42);
    await waitFor(() =>
      expect(byTestId(container, 'edit-expense-category-picker-button')?.textContent).toContain('Padel')
    );

    await user.click(byTestId(container, 'edit-expense-category-picker-button') as HTMLElement);
    await user.click(byTestId(container, 'edit-expense-category-add-new-button') as HTMLElement);
    await user.type(byTestId(container, 'edit-expense-category-create-input') as HTMLElement, 'food');
    await user.click(byTestId(container, 'edit-expense-category-create-submit-button') as HTMLElement);

    await waitFor(() => expect(createCategory).toHaveBeenCalledWith('food', GROUP_ID));
    await waitFor(() =>
      expect(byTestId(container, 'edit-expense-category-picker-button')?.textContent).toContain('Food')
    );
    await user.click(byTestId(container, 'edit-expense-category-picker-button') as HTMLElement);
    expect(container.querySelectorAll('[testid="edit-expense-category-option-1"]').length).toBe(1);
  });

  it('should list a category another member started using after the screen loaded, once the picker opens (AE1)', async () => {
    const memberPadel = { id: 40, code: 'CUSTOM_PADEL_2', label: 'Squash', isActive: true, isOwn: false };
    vi.mocked(getCategories)
      .mockResolvedValueOnce([FOOD, OTHER] as Awaited<ReturnType<typeof getCategories>>)
      .mockResolvedValue([FOOD, OTHER, memberPadel] as Awaited<ReturnType<typeof getCategories>>);
    const { container } = renderScreen(42);
    await waitFor(() =>
      expect(byTestId(container, 'edit-expense-category-picker-button')?.textContent).toContain('Padel')
    );
    expect(byTestId(container, 'edit-expense-category-option-40')).toBeNull();

    fireEvent.click(byTestId(container, 'edit-expense-category-picker-button') as HTMLElement);

    await waitFor(() => expect(byTestId(container, 'edit-expense-category-option-40')).not.toBeNull());
  });
});
