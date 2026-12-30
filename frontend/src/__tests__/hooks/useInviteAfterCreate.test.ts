import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { Alert } from 'react-native';
import { useInviteAfterCreate } from '../../hooks/useInviteAfterCreate';
import type { Group } from '../../services/groupService';

describe('useInviteAfterCreate', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('should open for the created group, then clear and alert when closed', () => {
    const { result } = renderHook(() => useInviteAfterCreate({ goBack: vi.fn() }));
    act(() => result.current.openFor({ id: 2 } as Group));
    expect(result.current.showMemberModal).toBe(true);
    expect(result.current.createdGroup).toEqual({ id: 2 });
    act(() => result.current.handleCloseMemberModal());
    expect(result.current.showMemberModal).toBe(false);
    expect(result.current.createdGroup).toBeNull();
    expect(Alert.alert).toHaveBeenCalledWith('Success', 'Group created!', expect.any(Array));
  });
});
