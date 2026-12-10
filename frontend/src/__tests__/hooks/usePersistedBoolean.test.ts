import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { getItem, setItem } = vi.hoisted(() => ({
  getItem: vi.fn<(k: string) => Promise<string | null>>(),
  setItem: vi.fn<(k: string, v: string) => Promise<void>>(),
}));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem, setItem } }));
const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock('../../utils/logger', () => ({ logger: { warn, error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { usePersistedBoolean } from '../../hooks/usePersistedBoolean';

describe('usePersistedBoolean', () => {
  beforeEach(() => {
    getItem.mockReset();
    setItem.mockReset();
    warn.mockReset();
    setItem.mockResolvedValue(undefined);
  });

  it.each(['banana', '1', 'TRUE'])('should fall back to the default true when stored value is %s', async (raw) => {
    getItem.mockResolvedValue(raw);
    const { result } = renderHook(() => usePersistedBoolean('k', true));
    await act(async () => { await getItem.mock.results[0].value; });
    expect(result.current[0]).toBe(true);
  });

  it('should apply a stored false once the read resolves', async () => {
    getItem.mockResolvedValue('false');
    const { result } = renderHook(() => usePersistedBoolean('k', true));
    await act(async () => { await getItem.mock.results[0].value; });
    expect(result.current[0]).toBe(false);
  });

  it('should keep the default and log when getItem rejects', async () => {
    getItem.mockRejectedValue(new Error('boom'));
    const { result } = renderHook(() => usePersistedBoolean('k', true));
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(result.current[0]).toBe(true);
  });

  it('should keep the new value and log when setItem rejects', async () => {
    getItem.mockResolvedValue(null);
    setItem.mockRejectedValue(new Error('disk full'));
    const { result } = renderHook(() => usePersistedBoolean('k', true));
    act(() => result.current[1](false));
    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(result.current[0]).toBe(false);
    expect(setItem).toHaveBeenCalledWith('k', 'false');
  });

  it('should not update state when the read resolves after unmount', async () => {
    let resolve!: (v: string | null) => void;
    getItem.mockReturnValue(new Promise<string | null>((r) => { resolve = r; }));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { result, unmount } = renderHook(() => usePersistedBoolean('k', true));
    unmount();
    await act(async () => { resolve('false'); await getItem.mock.results[0].value; });
    expect(result.current[0]).toBe(true);
    expect(errSpy).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });
});
