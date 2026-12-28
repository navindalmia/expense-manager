/**
 * Issue #214: once the on-open picker refresh succeeds, the "could not load
 * categories" row from the failed first load must go.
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

const members = [{ id: 1, name: 'Alice', email: 'alice@test.com' }];
const OTHER = { id: 7, code: 'OTHER', label: 'Other' };

function byTestId(container: HTMLElement, id: string): HTMLElement | null {
  return container.querySelector(`[testid="${id}"]`);
}

describe('issue #214: category load error after a successful refresh', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getLabels).mockResolvedValue([]);
    vi.mocked(getThemes).mockResolvedValue([]);
    vi.mocked(getGroup).mockResolvedValue({ id: 5, members } as unknown as Awaited<ReturnType<typeof getGroup>>);
  });

  it('should remove the error row when opening the picker loads the categories', async () => {
    vi.mocked(getCategories)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([OTHER] as Awaited<ReturnType<typeof getCategories>>);
    const navigation = { goBack: vi.fn(), setOptions: vi.fn() } as unknown as EditExpenseScreenProps['navigation'];
    const route = { params: { groupId: 5, groupName: 'G', groupCurrencyCode: 'GBP' } } as unknown as EditExpenseScreenProps['route'];
    const { container } = render(<EditExpenseScreen navigation={navigation} route={route} />);
    await waitFor(() => expect(byTestId(container, 'edit-expense-category-error')).not.toBeNull());

    fireEvent.click(byTestId(container, 'edit-expense-category-picker-button') as HTMLElement);
    await waitFor(() => expect(byTestId(container, 'edit-expense-category-option-7')).not.toBeNull());

    expect(byTestId(container, 'edit-expense-category-error')).toBeNull();
  });
});
