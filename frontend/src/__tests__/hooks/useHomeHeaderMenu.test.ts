import { describe, it, expect, vi } from 'vitest';
import { renderHook } from '@testing-library/react';

vi.mock('../../components/HomeMenu', () => ({ default: () => null }));

import { useHomeHeaderMenu } from '../../hooks/useHomeHeaderMenu';

describe('useHomeHeaderMenu', () => {
  it('should set the header menu once while its inputs are unchanged', () => {
    const navigation = { setOptions: vi.fn(), navigate: vi.fn() } as unknown as Parameters<typeof useHomeHeaderMenu>[0];
    const logout = vi.fn(async () => {});
    const { rerender } = renderHook(() => useHomeHeaderMenu(navigation, logout));
    rerender();
    expect(navigation.setOptions).toHaveBeenCalledTimes(1);
    expect(navigation.setOptions).toHaveBeenCalledWith({ headerRight: expect.any(Function) });
  });
});
