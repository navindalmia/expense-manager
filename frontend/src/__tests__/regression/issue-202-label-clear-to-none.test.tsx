/**
 * Issue #202: once a Label was selected on Add/Edit Expense it could not be
 * cleared back to none -- the picker had no "No label" row and the form sent
 * `labelId: undefined` (backend: "unchanged") instead of null.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor, fireEvent, act } from '@testing-library/react';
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

import { getCategories } from '../../services/categoryService';
import { getLabels } from '../../services/labelService';
import { getThemes } from '../../services/themeService';
import { getGroup } from '../../services/groupService';
import { getExpenseById, updateExpense, createExpense } from '../../services/expenseService';

const members = [{ id: 1, name: 'Alice', email: 'alice@test.com' }];

function byTestId(container: HTMLElement, id: string): HTMLElement | null {
  return container.querySelector(`[testid="${id}"]`);
}

function renderScreen(expenseId?: number) {
  const navigation = { goBack: vi.fn(), setOptions: vi.fn() } as unknown as EditExpenseScreenProps['navigation'];
  const route = {
    params: { ...(expenseId ? { expenseId } : {}), groupId: 1, groupName: 'G', groupCurrencyCode: 'GBP' },
  } as unknown as EditExpenseScreenProps['route'];
  return render(<EditExpenseScreen navigation={navigation} route={route} />);
}

function mockCommon(): void {
  vi.mocked(getCategories).mockResolvedValue([
    { id: 1, code: 'FOOD', label: 'Food' },
    { id: 3, code: 'TRAVEL', label: 'Travel' },
    { id: 7, code: 'OTHER', label: 'Other' },
  ] as Awaited<ReturnType<typeof getCategories>>);
  vi.mocked(getLabels).mockResolvedValue([{ id: 9, name: 'Work', userId: 1, isActive: true }] as Awaited<ReturnType<typeof getLabels>>);
  vi.mocked(getThemes).mockResolvedValue([]);
  vi.mocked(getGroup).mockResolvedValue({ id: 1, members } as unknown as Awaited<ReturnType<typeof getGroup>>);
}

describe('issue #202: clearing a label back to none', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCommon();
    vi.mocked(getExpenseById).mockResolvedValue({
      id: 42, title: 'Groceries', amount: 100, currency: { id: 1, code: 'GBP', label: 'GBP' },
      paidById: 1, paidBy: members[0], categoryId: 7, category: { id: 7, code: 'OTHER', label: 'Other' },
      labelId: 9, splitType: 'AMOUNT', splitWith: members, splitAmount: [100], splitPercentage: [],
      expenseDate: '2026-04-11T12:00:00Z', createdAt: '2026-04-11T12:00:00Z', settled: false,
    } as unknown as Awaited<ReturnType<typeof getExpenseById>>);
    vi.mocked(updateExpense).mockResolvedValue({ id: 42 } as Awaited<ReturnType<typeof updateExpense>>);
    vi.mocked(createExpense).mockResolvedValue({ id: 43 } as Awaited<ReturnType<typeof createExpense>>);
  });

  it('should send labelId: null when the user picks "No label" on an expense that had a label', async () => {
    const { container } = renderScreen(42);
    await waitFor(() => expect(byTestId(container, 'edit-expense-label-picker-button')?.textContent).toContain('Work'));

    fireEvent.click(byTestId(container, 'edit-expense-label-picker-button') as HTMLElement);
    expect(byTestId(container, 'edit-expense-label-option-0')?.textContent).toContain('No label');
    fireEvent.click(byTestId(container, 'edit-expense-label-option-0') as HTMLElement);
    expect(byTestId(container, 'edit-expense-label-picker-button')?.textContent).toContain('Select label...');
    fireEvent.click(byTestId(container, 'edit-expense-save-button') as HTMLElement);

    await waitFor(() => expect(updateExpense).toHaveBeenCalled());
    expect(vi.mocked(updateExpense).mock.calls[0][1].labelId).toBeNull();
  });

  it('should keep sending the existing labelId when the label was not touched', async () => {
    const { container } = renderScreen(42);
    await waitFor(() => expect(byTestId(container, 'edit-expense-label-picker-button')?.textContent).toContain('Work'));

    fireEvent.click(byTestId(container, 'edit-expense-save-button') as HTMLElement);

    await waitFor(() => expect(updateExpense).toHaveBeenCalled());
    expect(vi.mocked(updateExpense).mock.calls[0][1].labelId).toBe(9);
  });

  it('should omit labelId when creating an expense after picking a label then "No label"', async () => {
    const { container } = renderScreen();
    await waitFor(() => expect(byTestId(container, 'edit-expense-title-input')).not.toBeNull());
    fireEvent.change(byTestId(container, 'edit-expense-title-input') as HTMLElement, { target: { value: 'Lunch' } });
    fireEvent.change(byTestId(container, 'edit-expense-amount-input') as HTMLElement, { target: { value: '12' } });

    fireEvent.click(byTestId(container, 'edit-expense-label-picker-button') as HTMLElement);
    fireEvent.click(byTestId(container, 'edit-expense-label-option-9') as HTMLElement);
    expect(byTestId(container, 'edit-expense-label-picker-button')?.textContent).toContain('Work');
    fireEvent.click(byTestId(container, 'edit-expense-label-picker-button') as HTMLElement);
    fireEvent.click(byTestId(container, 'edit-expense-label-option-0') as HTMLElement);
    fireEvent.click(byTestId(container, 'edit-expense-save-button') as HTMLElement);

    await waitFor(() => expect(createExpense).toHaveBeenCalled());
    expect(vi.mocked(createExpense).mock.calls[0][0].labelId).toBeUndefined();
  });
});
