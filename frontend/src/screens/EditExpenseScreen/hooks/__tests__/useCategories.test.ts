import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCategories } from '../useCategories';
import { getCategories } from '../../../../services/categoryService';

vi.mock('../../../../services/categoryService', () => ({ getCategories: vi.fn() }));

const FOOD = { id: 1, code: 'FOOD', label: 'Food' };
const PADEL = { id: 40, code: 'CUSTOM_PADEL', label: 'Padel' };

describe('useCategories', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should surface a failed load only when asked to', async () => {
    vi.mocked(getCategories).mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useCategories(5));

    const load = await result.current.loadCategories();
    act(() => result.current.applyLoad(load, false));
    expect(result.current.categoriesError).toBe(false);

    act(() => result.current.applyLoad(load, true));
    expect(result.current.categoriesError).toBe(true);
  });

  it('should keep rows dropped by a newer list among the known ones', async () => {
    vi.mocked(getCategories).mockResolvedValue([FOOD]);
    const { result } = renderHook(() => useCategories(5));
    act(() => result.current.applyLoad({ categories: [PADEL], failed: false }, true));

    await act(() => result.current.refreshCategories(() => false));

    expect(result.current.categories).toEqual([FOOD]);
    expect(result.current.knownCategories).toEqual([PADEL, FOOD]);
  });

  it('should ignore a refresh that arrives after the picker closed', async () => {
    vi.mocked(getCategories).mockResolvedValue([FOOD]);
    const { result } = renderHook(() => useCategories(5));

    await act(() => result.current.refreshCategories(() => true));

    expect(result.current.categories).toEqual([]);
  });
});
