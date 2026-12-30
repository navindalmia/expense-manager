import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { mockGet } = vi.hoisted(() => ({ mockGet: vi.fn() }));
vi.mock('../../api/http', () => ({ http: { get: mockGet } }));
vi.mock('@react-navigation/native', () => ({ useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) }));
vi.mock('../../utils/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));

import { useGroups } from '../../hooks/useGroups';

const logout = vi.fn();
const reply = (id: number) => ({ data: { data: [{ id }] } });
const setup = () => renderHook(() => useGroups(logout));

describe('useGroups', () => {
  beforeEach(() => {
    mockGet.mockReset();
    logout.mockClear();
  });

  it('should load the groups on focus', async () => {
    mockGet.mockResolvedValue(reply(1));
    const { result } = setup();
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.groups).toEqual([{ id: 1 }]);
    expect(mockGet).toHaveBeenCalledWith('/groups');
  });

  it('should log out when the session has expired', async () => {
    mockGet.mockRejectedValue({ data: { error: 'AUTH_FAILED' } });
    setup();
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });

  it('should set an error for a failed load but not for a failed silent refresh', async () => {
    mockGet.mockRejectedValue(new Error('down'));
    const { result } = setup();
    await waitFor(() => expect(result.current.error).toBe('down'));
    mockGet.mockResolvedValue(reply(1));
    await act(() => result.current.loadGroups());
    mockGet.mockRejectedValue(new Error('again'));
    await act(() => result.current.loadGroups({ silent: true }));
    expect(result.current.error).toBeNull();
    expect(result.current.groups).toEqual([{ id: 1 }]);
  });

  it('should ignore an older response that arrives last', async () => {
    let resolveOld!: (v: unknown) => void;
    mockGet.mockReturnValueOnce(new Promise((r) => { resolveOld = r; })).mockResolvedValueOnce(reply(2));
    const { result } = setup();
    await act(() => result.current.loadGroups());
    await act(async () => resolveOld(reply(1)));
    expect(result.current.groups).toEqual([{ id: 2 }]);
  });
});
