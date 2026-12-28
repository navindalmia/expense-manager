import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useCategoryPicker } from '../useCategoryPicker';

vi.mock('../../../../services/categoryService', () => ({ createCategory: vi.fn() }));

const FOOD = { id: 1, code: 'FOOD', label: 'Food' };
const OTHER = { id: 7, code: 'OTHER', label: 'Other' };

function setup(isCreateMode: boolean, selectedId: number | null) {
  const onChange = vi.fn();
  const onUserPick = vi.fn();
  const categories = [FOOD, OTHER];
  const refreshCategories = vi.fn().mockResolvedValue(undefined);
  const hook = renderHook(() =>
    useCategoryPicker({
      groupId: 5, isCreateMode, categories, knownCategories: categories, refreshCategories,
      selectedId, current: null, onChange, onUserPick,
    })
  );
  return { hook, onChange, onUserPick };
}

describe('useCategoryPicker', () => {
  it('should default to Other in create mode only', () => {
    expect(setup(true, null).onChange).toHaveBeenCalledWith(7);
    expect(setup(false, null).onChange).not.toHaveBeenCalled();
  });

  it('should report a user pick before changing the selection', () => {
    const { hook, onChange, onUserPick } = setup(false, 7);

    hook.result.current.dropdownProps.onSelect({ id: 1, name: 'Food' });

    expect(onUserPick).toHaveBeenCalled();
    expect(onChange).toHaveBeenCalledWith(1);
  });
});
