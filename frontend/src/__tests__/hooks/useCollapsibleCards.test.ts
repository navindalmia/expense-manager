import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const { store, getItem, setItem } = vi.hoisted(() => {
  const s = new Map<string, string>();
  return {
    store: s,
    getItem: vi.fn(async (k: string): Promise<string | null> => s.get(k) ?? null),
    setItem: vi.fn(async (k: string, v: string): Promise<void> => { s.set(k, v); }),
  };
});
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem, setItem } }));
vi.mock('../../utils/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { useCollapsibleCards, COMPACT_VIEW_STORAGE_KEY } from '../../hooks/useCollapsibleCards';

describe('useCollapsibleCards', () => {
  beforeEach(() => {
    store.clear();
    getItem.mockClear();
    setItem.mockClear();
  });

  it('should default to collapsed when nothing is stored', async () => {
    const { result } = renderHook(() => useCollapsibleCards());
    await waitFor(() => expect(getItem).toHaveBeenCalledWith(COMPACT_VIEW_STORAGE_KEY));
    expect(result.current.compact).toBe(true);
    expect(result.current.isCollapsed(1)).toBe(true);
  });

  it('should let a saved expanded choice win over the collapsed default', async () => {
    store.set(COMPACT_VIEW_STORAGE_KEY, 'false');
    const { result } = renderHook(() => useCollapsibleCards());
    await waitFor(() => expect(result.current.compact).toBe(false));
    expect(result.current.isCollapsed(1)).toBe(false);
  });

  it('should collapse every card when compact is switched on', () => {
    const { result } = renderHook(() => useCollapsibleCards());
    act(() => result.current.setCompact(false));
    act(() => result.current.setCompact(true));
    expect(result.current.isCollapsed(1)).toBe(true);
    expect(result.current.isCollapsed(2)).toBe(true);
  });

  it('should let one card override the all-cards choice', () => {
    const { result } = renderHook(() => useCollapsibleCards());
    act(() => result.current.toggleCard(1));
    expect(result.current.isCollapsed(1)).toBe(false);
    expect(result.current.isCollapsed(2)).toBe(true);
    act(() => result.current.toggleCard(1));
    expect(result.current.isCollapsed(1)).toBe(true);
  });

  it('should reset per-card overrides when the all-cards switch is flipped', () => {
    const { result } = renderHook(() => useCollapsibleCards());
    act(() => result.current.toggleCard(1));
    act(() => result.current.setCompact(true));
    expect(result.current.isCollapsed(1)).toBe(true);
  });

  it('should persist the all-cards choice', () => {
    const { result } = renderHook(() => useCollapsibleCards());
    act(() => result.current.setCompact(true));
    expect(setItem).toHaveBeenCalledWith(COMPACT_VIEW_STORAGE_KEY, 'true');
  });

  it('should keep the new choice when saving it fails', async () => {
    setItem.mockRejectedValueOnce(new Error('disk full'));
    const { result } = renderHook(() => useCollapsibleCards());
    await act(async () => { result.current.setCompact(true); });
    expect(result.current.compact).toBe(true);
  });

  it('should fall back to collapsed when the stored value is unrecognized', async () => {
    store.set(COMPACT_VIEW_STORAGE_KEY, 'banana');
    const { result } = renderHook(() => useCollapsibleCards());
    await act(async () => { await Promise.resolve(); });
    expect(result.current.compact).toBe(true);
  });

  it('should restore a stored compact choice on mount', async () => {
    store.set(COMPACT_VIEW_STORAGE_KEY, 'true');
    const { result } = renderHook(() => useCollapsibleCards());
    await waitFor(() => expect(result.current.compact).toBe(true));
    expect(result.current.isCollapsed(5)).toBe(true);
  });

  it('should stay collapsed (the default) when reading storage fails', async () => {
    getItem.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useCollapsibleCards());
    await waitFor(() => expect(getItem).toHaveBeenCalled());
    expect(result.current.compact).toBe(true);
  });

  it('should not let a late storage read overwrite a user choice', async () => {
    let resolve: (v: string | null) => void = () => undefined;
    getItem.mockImplementationOnce(() => new Promise<string | null>(r => { resolve = r; }));
    const { result } = renderHook(() => useCollapsibleCards());
    act(() => result.current.setCompact(false));
    await act(async () => { resolve('true'); });
    expect(result.current.compact).toBe(false);
  });
});
