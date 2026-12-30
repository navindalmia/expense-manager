/**
 * Issue #214 follow-ups: removing one emoji must not leave a new one behind, and
 * a category refresh that lands after the picker closed is ignored.
 */

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, waitFor, fireEvent, act } from '@testing-library/react';
import EditExpenseScreen from '../../screens/EditExpenseScreen';
import { stripEmoji } from '../../utils/emoji';
import type { EditExpenseScreenProps } from '../../types/navigation';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 1, email: 'alice@test.com', name: 'Alice' } }),
}));
vi.mock('../../services/categoryService', () => ({ getCategories: vi.fn(), createCategory: vi.fn() }));
vi.mock('../../services/labelService', () => ({ getLabels: vi.fn().mockResolvedValue([]), createLabel: vi.fn() }));
vi.mock('../../services/themeService', () => ({ getThemes: vi.fn().mockResolvedValue([]), createTheme: vi.fn() }));
vi.mock('../../services/groupService', () => ({
  getGroup: vi.fn().mockResolvedValue({ id: 5, members: [{ id: 1, name: 'Alice', email: 'alice@test.com' }] }),
}));
vi.mock('../../services/expenseService', () => ({
  getExpenseById: vi.fn(),
  createExpense: vi.fn(),
  updateExpense: vi.fn(),
  deleteExpense: vi.fn(),
  suggestExpenses: vi.fn(),
}));

import { getCategories } from '../../services/categoryService';

type Categories = Awaited<ReturnType<typeof getCategories>>;

const OTHER = { id: 7, code: 'OTHER', label: 'Other' };
const LATE = { id: 40, code: 'CUSTOM_LATE', label: 'Late' };

function byTestId(container: HTMLElement, id: string): HTMLElement | null {
  return container.querySelector(`[testid="${id}"]`);
}

describe('issue #214: stripEmoji between keycap halves', () => {
  it('should also remove the keycap formed by the digit and mark it leaves behind', () => {
    expect(stripEmoji('1\u{1F600}\u20E3')).toEqual({ text: '', removed: true });
  });
});

describe('issue #214: refresh still in flight when the picker closes', () => {
  it('should ignore the late response', async () => {
    let answer: (list: Categories) => void = () => undefined;
    vi.mocked(getCategories)
      .mockResolvedValueOnce([OTHER] as Categories)
      .mockImplementationOnce(() => new Promise<Categories>((resolve) => { answer = resolve; }))
      .mockImplementation(() => new Promise<Categories>(() => undefined));
    const navigation = { goBack: vi.fn(), setOptions: vi.fn() } as unknown as EditExpenseScreenProps['navigation'];
    const route = { params: { groupId: 5, groupName: 'G', groupCurrencyCode: 'GBP' } } as unknown as EditExpenseScreenProps['route'];
    const { container } = render(<EditExpenseScreen navigation={navigation} route={route} />);
    const click = (id: string): boolean => fireEvent.click(byTestId(container, id) as HTMLElement);
    await waitFor(() => expect(byTestId(container, 'edit-expense-category-picker-button')).not.toBeNull());

    click('edit-expense-category-picker-button');
    await waitFor(() => expect(getCategories).toHaveBeenCalledTimes(2));
    click('edit-expense-category-modal-close-button');
    await act(async () => answer([OTHER, LATE] as Categories));
    click('edit-expense-category-picker-button');

    expect(byTestId(container, 'edit-expense-category-option-7')).not.toBeNull();
    expect(byTestId(container, 'edit-expense-category-option-40')).toBeNull();
  });
});
