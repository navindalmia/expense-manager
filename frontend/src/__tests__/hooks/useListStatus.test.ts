import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useListStatus } from '../../hooks/useListStatus';

describe('useListStatus', () => {
  it('should start loading, not refreshing and without an error', () => {
    const { result } = renderHook(() => useListStatus());
    expect(result.current).toMatchObject({ loading: true, refreshing: false, error: null });
    act(() => result.current.setError('down'));
    expect(result.current.error).toBe('down');
  });
});
