import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { Alert } from 'react-native';
import { useDeleteGroup } from '../../hooks/useDeleteGroup';
import type { Group } from '../../services/groupService';

const mockDelete = vi.fn();
vi.mock('../../services/groupService', () => ({ deleteGroup: (...a: unknown[]) => mockDelete(...a) }));

const group = { id: 3, name: 'Flat', createdBy: { id: 1 } } as unknown as Group;
const press = (label: string): void => {
  const buttons = vi.mocked(Alert.alert).mock.calls[0]?.[2] as Array<{ text: string; onPress?: () => unknown }>;
  buttons.find((b) => b.text === label)?.onPress?.();
};

describe('useDeleteGroup', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('should not ask for confirmation for a non-creator', () => {
    const { result } = renderHook(() => useDeleteGroup({ group, currentUserId: 2, onClose: vi.fn() }));
    act(() => result.current.handleDelete());
    expect(result.current.canDelete).toBe(false);
    expect(Alert.alert).not.toHaveBeenCalled();
  });

  it('should delete after confirmation and notify', async () => {
    mockDelete.mockResolvedValue({});
    const onDeleted = vi.fn();
    const onClose = vi.fn();
    const { result } = renderHook(() => useDeleteGroup({ group, currentUserId: 1, onDeleted, onClose }));
    act(() => result.current.handleDelete());
    expect(result.current.confirmingDelete).toBe(true);
    await act(async () => { press('Delete'); });
    expect(onDeleted).toHaveBeenCalledWith(3);
    expect(onClose).toHaveBeenCalled();
    expect(result.current.deleting).toBe(false);
  });
});
