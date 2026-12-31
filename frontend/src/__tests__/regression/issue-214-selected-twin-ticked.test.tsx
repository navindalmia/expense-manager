/**
 * Issue #214: a suggestion can select another member's category that the list
 * hides behind a same-named row. The selected row must take that place, so it is
 * ticked and tapping the name (or retyping it) does not switch rows.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, fireEvent } from '@testing-library/react';
import EditExpenseScreen from '../../screens/EditExpenseScreen';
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
import { suggestExpenses, type SuggestExpensesResult } from '../../services/expenseService';

const members = [{ id: 1, name: 'Bob', email: 'bob@test.com' }];
const OTHER = { id: 7, code: 'OTHER', label: 'Other' };
const OWN_PADEL = { id: 40, code: 'CUSTOM_PADEL_B', label: 'padel', isActive: true };
const THEIR_PADEL = { id: 30, code: 'CUSTOM_PADEL_A', label: 'Padel', isActive: true };

const FROM_HISTORY: SuggestExpensesResult = {
  matches: [],
  categorySuggestion: { categoryId: THEIR_PADEL.id, code: THEIR_PADEL.code, source: 'history', category: THEIR_PADEL },
};
const FROM_MATCH: SuggestExpensesResult = {
  matches: [{ expenseId: 10, title: 'Court', amount: 45, categoryId: THEIR_PADEL.id, category: THEIR_PADEL, splitWithIds: [1] }],
  categorySuggestion: null,
};

function byTestId(container: HTMLElement, id: string): HTMLElement | null {
  return container.querySelector(`[testid="${id}"]`);
}

const click = (container: HTMLElement, id: string): boolean => fireEvent.click(byTestId(container, id) as HTMLElement);

const categoryLabel = (container: HTMLElement): string =>
  byTestId(container, 'edit-expense-category-picker-button')?.textContent ?? '';

async function selectTheirPadel(result: SuggestExpensesResult): Promise<HTMLElement> {
  vi.mocked(suggestExpenses).mockResolvedValue(result);
  const navigation = { goBack: vi.fn(), setOptions: vi.fn() } as unknown as EditExpenseScreenProps['navigation'];
  const route = { params: { groupId: 5, groupName: 'G', groupCurrencyCode: 'GBP' } } as unknown as EditExpenseScreenProps['route'];
  const { container } = render(<EditExpenseScreen navigation={navigation} route={route} />);
  await waitFor(() => expect(categoryLabel(container)).toContain('Other'));
  fireEvent.change(byTestId(container, 'edit-expense-title-input') as HTMLElement, { target: { value: 'Court' } });
  if (result.matches.length > 0) {
    await waitFor(() => expect(byTestId(container, 'edit-expense-title-suggestion-10')).not.toBeNull());
    click(container, 'edit-expense-title-suggestion-10');
  }
  await waitFor(() => expect(categoryLabel(container)).toContain('Padel'));
  click(container, 'edit-expense-category-picker-button');
  return container;
}

describe('issue #214: selected category hidden behind a same-named row', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getCategories).mockResolvedValue([OTHER, OWN_PADEL] as Awaited<ReturnType<typeof getCategories>>);
    vi.mocked(getLabels).mockResolvedValue([]);
    vi.mocked(getThemes).mockResolvedValue([]);
    vi.mocked(getGroup).mockResolvedValue({ id: 5, members } as unknown as Awaited<ReturnType<typeof getGroup>>);
  });

  it.each([
    ['history suggestion', FROM_HISTORY],
    ['past-expense suggestion', FROM_MATCH],
  ])('should tick the row selected by a %s and keep it when tapped', async (_name, result) => {
    const container = await selectTheirPadel(result);

    expect(byTestId(container, 'edit-expense-category-option-40')).toBeNull();
    expect(byTestId(container, 'edit-expense-category-option-30-selected-mark')).not.toBeNull();
    click(container, 'edit-expense-category-option-30');
    click(container, 'edit-expense-category-picker-button');
    expect(byTestId(container, 'edit-expense-category-option-30-selected-mark')).not.toBeNull();
  });

  it('should keep the selected row when its own name is typed into "Add new"', async () => {
    vi.mocked(createCategory).mockResolvedValue(OWN_PADEL);
    const container = await selectTheirPadel(FROM_HISTORY);

    click(container, 'edit-expense-category-add-new-button');
    fireEvent.change(byTestId(container, 'edit-expense-category-create-input') as HTMLElement, { target: { value: 'PADEL' } });
    click(container, 'edit-expense-category-create-submit-button');
    await waitFor(() => expect(byTestId(container, 'edit-expense-category-create-input')).toBeNull());

    click(container, 'edit-expense-category-picker-button');
    expect(byTestId(container, 'edit-expense-category-option-30-selected-mark')).not.toBeNull();
    expect(createCategory).not.toHaveBeenCalled();
  });
});
