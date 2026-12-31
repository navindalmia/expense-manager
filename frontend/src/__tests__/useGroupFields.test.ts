import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGroupFields } from '../hooks/useGroupFields';

describe('useGroupFields', () => {
  it('should start empty with GBP and no errors', () => {
    const { result } = renderHook(() => useGroupFields());
    expect(result.current).toMatchObject({ name: '', description: '', currency: 'GBP', loading: false, errors: {} });
  });

  it('should update a field', () => {
    const { result } = renderHook(() => useGroupFields());
    act(() => result.current.setName('Trip'));
    expect(result.current.name).toBe('Trip');
  });
});
