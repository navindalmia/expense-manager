import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCreateItem } from '../../hooks/useCreateItem';

const setup = (onCreateNew: (name: string) => Promise<string>) => {
  const onCreated = vi.fn();
  const hook = renderHook(() => useCreateItem(onCreateNew, onCreated));
  return { ...hook, onCreated };
};

describe('useCreateItem', () => {
  it('should create with the trimmed name and report the created item', async () => {
    const create = vi.fn(async (n: string) => `made ${n}`);
    const { result, onCreated } = setup(create);
    act(() => result.current.startCreate());
    act(() => result.current.changeName('  Rent '));
    await act(() => result.current.submitCreate());
    expect(create).toHaveBeenCalledWith('Rent');
    expect(onCreated).toHaveBeenCalledWith('made Rent');
    expect(result.current.submitting).toBe(false);
  });

  it('should not submit a blank name', async () => {
    const create = vi.fn(async (n: string) => n);
    const { result } = setup(create);
    act(() => result.current.changeName('   '));
    await act(() => result.current.submitCreate());
    expect(create).not.toHaveBeenCalled();
  });

  it('should keep the name with the error, and clear both on cancel', async () => {
    const { result, onCreated } = setup(async () => { throw new Error('exists'); });
    act(() => result.current.startCreate());
    act(() => result.current.changeName('Food'));
    await act(() => result.current.submitCreate());
    expect(result.current).toMatchObject({ creating: true, newName: 'Food', createError: 'exists', submitting: false });
    expect(onCreated).not.toHaveBeenCalled();
    act(() => result.current.cancelCreate());
    expect(result.current).toMatchObject({ creating: false, newName: '', createError: null });
  });
});
