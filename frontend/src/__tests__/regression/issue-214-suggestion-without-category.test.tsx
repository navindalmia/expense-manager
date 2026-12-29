/**
 * Issue #214: a suggestion whose category was disabled prefills everything else
 * and leaves the current category alone; a suggested category that is not in the
 * fetched list still renders its label.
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

import { getCategories } from '../../services/categoryService';
import { getLabels } from '../../services/labelService';
import { getThemes } from '../../services/themeService';
import { getGroup } from '../../services/groupService';
import { suggestExpenses } from '../../services/expenseService';

const members = [{ id: 1, name: 'Alice', email: 'alice@test.com' }];
const FOOD = { id: 1, code: 'FOOD', label: 'Food' };
const OTHER = { id: 7, code: 'OTHER', label: 'Other' };
const SQUASH = { id: 40, code: 'CUSTOM_SQUASH', label: 'Squash', isActive: true };

function byTestId(container: HTMLElement, id: string): HTMLElement {
  return container.querySelector(`[testid="${id}"]`) as HTMLElement;
}

const categoryLabel = (container: HTMLElement): string =>
  byTestId(container, 'edit-expense-category-picker-button')?.textContent ?? '';

async function renderAndType(title: string): Promise<HTMLElement> {
  const navigation = { goBack: vi.fn(), setOptions: vi.fn() } as unknown as EditExpenseScreenProps['navigation'];
  const route = { params: { groupId: 5, groupName: 'G', groupCurrencyCode: 'GBP' } } as unknown as EditExpenseScreenProps['route'];
  const { container } = render(<EditExpenseScreen navigation={navigation} route={route} />);
  await waitFor(() => expect(categoryLabel(container)).toContain('Other'));
  fireEvent.change(byTestId(container, 'edit-expense-title-input'), { target: { value: title } });
  return container;
}

describe('issue #214: suggestion category handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCategories).mockResolvedValue([FOOD, OTHER] as Awaited<ReturnType<typeof getCategories>>);
    vi.mocked(getLabels).mockResolvedValue([]);
    vi.mocked(getThemes).mockResolvedValue([]);
    vi.mocked(getGroup).mockResolvedValue({ id: 5, members } as unknown as Awaited<ReturnType<typeof getGroup>>);
  });

  it('should prefill the other fields and keep the current category when the match has none', async () => {
    vi.mocked(suggestExpenses).mockResolvedValue({
      matches: [{ expenseId: 10, title: 'Padel court', amount: 45, splitWithIds: [1] }],
      categorySuggestion: null,
    });
    const container = await renderAndType('Padel');
    await waitFor(() => expect(byTestId(container, 'edit-expense-title-suggestion-10')).not.toBeNull());

    fireEvent.click(byTestId(container, 'edit-expense-category-picker-button'));
    fireEvent.click(byTestId(container, 'edit-expense-category-option-1'));
    await waitFor(() => expect(categoryLabel(container)).toContain('Food'));
    fireEvent.click(byTestId(container, 'edit-expense-title-suggestion-10'));

    expect((byTestId(container, 'edit-expense-title-input') as HTMLInputElement).value).toBe('Padel court');
    expect((byTestId(container, 'edit-expense-amount-input') as HTMLInputElement).value).toBe('45');
    expect(categoryLabel(container)).toContain('Food');
  });

  it('should still apply a later suggestion after picking a match that has no category', async () => {
    vi.mocked(suggestExpenses)
      .mockResolvedValueOnce({
        matches: [{ expenseId: 10, title: 'Padel court', amount: 45, splitWithIds: [1] }],
        categorySuggestion: null,
      })
      .mockResolvedValue({
        matches: [],
        categorySuggestion: { categoryId: 40, code: SQUASH.code, source: 'keyword', category: SQUASH },
      });
    const container = await renderAndType('Padel');
    await waitFor(() => expect(byTestId(container, 'edit-expense-title-suggestion-10')).not.toBeNull());
    fireEvent.click(byTestId(container, 'edit-expense-title-suggestion-10'));

    fireEvent.change(byTestId(container, 'edit-expense-title-input'), { target: { value: 'Squash' } });

    await waitFor(() => expect(categoryLabel(container)).toContain('Squash'));
  });

  it('should label a suggested category that is not in the fetched list', async () => {
    vi.mocked(suggestExpenses).mockResolvedValue({
      matches: [],
      categorySuggestion: { categoryId: 40, code: SQUASH.code, source: 'history', category: SQUASH },
    });

    const container = await renderAndType('Squash');

    await waitFor(() => expect(categoryLabel(container)).toContain('Squash'));
  });
});
