import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';

vi.mock('../../utils/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));

import { useEditGroupModal } from '../../hooks/useEditGroupModal';
import type { Group } from '../../services/groupService';

const group = { id: 1, name: 'Trip', members: [] } as unknown as Group;
const setup = () => {
  const setGroups = vi.fn();
  const loadGroups = vi.fn(async () => {});
  const hook = renderHook(() => useEditGroupModal(setGroups, loadGroups));
  act(() => hook.result.current.openEdit(group));
  return { ...hook, setGroups, loadGroups };
};

describe('useEditGroupModal', () => {
  it('should open for the chosen group', () => {
    const { result } = setup();
    expect(result.current).toMatchObject({ editModalVisible: true, selectedGroupForEdit: group });
  });

  it.each(['handleEditClose', 'handleEditSuccess'] as const)('should close and silently reload on %s', (name) => {
    const { result, loadGroups } = setup();
    act(() => result.current[name](group));
    expect(result.current).toMatchObject({ editModalVisible: false, selectedGroupForEdit: null });
    expect(loadGroups).toHaveBeenCalledWith({ silent: true });
  });

  it('should drop a deleted group from the list without reloading', () => {
    const { result, setGroups, loadGroups } = setup();
    act(() => result.current.handleGroupDeleted(1));
    const update = setGroups.mock.calls[0][0] as (groups: Group[]) => Group[];
    expect(update([group])).toEqual([]);
    expect(result.current.editModalVisible).toBe(false);
    expect(loadGroups).not.toHaveBeenCalled();
  });
});
