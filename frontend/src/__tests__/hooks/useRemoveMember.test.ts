import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { Alert } from 'react-native';
import { useRemoveMember } from '../../hooks/useRemoveMember';
import type { Group } from '../../services/groupService';

const mockRemove = vi.fn();
vi.mock('../../services/groupService', () => ({ removeMemberFromGroup: (...a: unknown[]) => mockRemove(...a) }));

const group = { id: 1 } as Group;

describe('useRemoveMember', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('should remove after confirmation and drop any pending add result', async () => {
    const updated = { id: 1, members: [] } as unknown as Group;
    mockRemove.mockResolvedValue(updated);
    const onMemberAdded = vi.fn();
    const pendingResultRef = { current: group as Group | null };
    const { result } = renderHook(() => useRemoveMember({
      group, onMemberAdded, setLoading: vi.fn(), lastActionFinishedAtRef: { current: 0 }, pendingResultRef,
    }));
    result.current(2, 'Bob');
    const buttons = vi.mocked(Alert.alert).mock.calls[0]?.[2] as Array<{ text: string; onPress?: () => unknown }>;
    await act(async () => { await buttons.find((b) => b.text === 'Remove')?.onPress?.(); });
    expect(mockRemove).toHaveBeenCalledWith(1, 2);
    expect(onMemberAdded).toHaveBeenCalledWith(updated);
    expect(pendingResultRef.current).toBeNull();
  });

  it('should do nothing without a group', () => {
    const { result } = renderHook(() => useRemoveMember({
      group: null, onMemberAdded: vi.fn(), setLoading: vi.fn(),
      lastActionFinishedAtRef: { current: 0 }, pendingResultRef: { current: null },
    }));
    result.current(2, 'Bob');
    expect(Alert.alert).not.toHaveBeenCalled();
  });
});
