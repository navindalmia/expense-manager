import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useGroupEditForm } from '../../hooks/useGroupEditForm';
import type { Group } from '../../services/groupService';

const mockUpdate = vi.fn();
vi.mock('../../services/groupService', () => ({ updateGroup: (...a: unknown[]) => mockUpdate(...a) }));

const group = { id: 3, name: 'Flat', theme: { id: 5, name: 'T' } } as unknown as Group;

describe('useGroupEditForm', () => {
  beforeEach(() => { mockUpdate.mockReset().mockResolvedValue(group); });

  it('should initialise from the group, falling back to USD, and save', async () => {
    const setThemeId = vi.fn();
    const onSuccess = vi.fn();
    const onClose = vi.fn();
    const { result } = renderHook(() =>
      useGroupEditForm({ visible: true, group, themeId: 5, setThemeId, onSuccess, onClose }));
    expect(setThemeId).toHaveBeenCalledWith(5);
    expect(result.current.currency).toBe('USD');
    await act(async () => { await result.current.handleSave(); });
    expect(mockUpdate).toHaveBeenCalledWith(3, { name: 'Flat', description: undefined, currency: 'USD', themeId: 5 });
    expect(onSuccess).toHaveBeenCalledWith(group);
    expect(onClose).toHaveBeenCalled();
  });

  it('should not save an empty name', async () => {
    const { result } = renderHook(() => useGroupEditForm({
      visible: false, group, themeId: null, setThemeId: vi.fn(), onSuccess: vi.fn(), onClose: vi.fn(),
    }));
    await act(async () => { await result.current.handleSave(); });
    expect(result.current.errors.name).toBe('Group name is required');
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
