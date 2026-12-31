import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAddMember } from '../../hooks/useAddMember';
import type { Group } from '../../services/groupService';

const mockAdd = vi.fn();
vi.mock('../../services/groupService', () => ({ addMemberByEmail: (...a: unknown[]) => mockAdd(...a) }));

const group = { id: 1 } as Group;

const setup = (): ReturnType<typeof renderHook<ReturnType<typeof useAddMember>, unknown>> & { setLoading: ReturnType<typeof vi.fn> } => {
  const setLoading = vi.fn();
  const onMemberAdded = vi.fn();
  const lastActionFinishedAtRef = { current: 0 };
  const hook = renderHook(() => useAddMember({ visible: true, group, onMemberAdded, setLoading, lastActionFinishedAtRef }));
  return { ...hook, setLoading };
};

describe('useAddMember', () => {
  beforeEach(() => { mockAdd.mockReset(); });

  it('should reject an empty email without calling the service', async () => {
    const { result } = setup();
    await act(async () => { await result.current.handleAddMember(); });
    expect(result.current.error).toBe('Please enter an email address');
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it('should surface a service failure and clear loading', async () => {
    mockAdd.mockRejectedValue(new Error('taken'));
    const { result, setLoading } = setup();
    act(() => result.current.changeEmail('a@b.co'));
    await act(async () => { await result.current.handleAddMember(); });
    expect(result.current.error).toBe('taken');
    expect(setLoading).toHaveBeenLastCalledWith(false);
  });
});
