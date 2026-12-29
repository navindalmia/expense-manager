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

import { useSummaryCardExpanded, SUMMARY_EXPANDED_STORAGE_KEY } from '../../hooks/useSummaryCardExpanded';

describe('useSummaryCardExpanded', () => {
  beforeEach(() => {
    store.clear();
    getItem.mockClear();
    setItem.mockClear();
  });

  it('should default to collapsed when nothing is stored', async () => {
    const { result } = renderHook(() => useSummaryCardExpanded());
    await waitFor(() => expect(getItem).toHaveBeenCalledWith(SUMMARY_EXPANDED_STORAGE_KEY));
    expect(result.current.expanded).toBe(false);
  });

  it('should let a saved expanded choice win', async () => {
    store.set(SUMMARY_EXPANDED_STORAGE_KEY, 'true');
    const { result } = renderHook(() => useSummaryCardExpanded());
    await waitFor(() => expect(result.current.expanded).toBe(true));
  });

  it('should fall back to collapsed for an unrecognised stored value', async () => {
    store.set(SUMMARY_EXPANDED_STORAGE_KEY, 'banana');
    const { result } = renderHook(() => useSummaryCardExpanded());
    await waitFor(() => expect(getItem).toHaveBeenCalled());
    expect(result.current.expanded).toBe(false);
  });

  it('should persist the choice when toggled', () => {
    const { result } = renderHook(() => useSummaryCardExpanded());
    act(() => result.current.setExpanded(true));
    expect(result.current.expanded).toBe(true);
    expect(setItem).toHaveBeenCalledWith(SUMMARY_EXPANDED_STORAGE_KEY, 'true');
  });

  it('should not let a late storage read overwrite the user choice', async () => {
    store.set(SUMMARY_EXPANDED_STORAGE_KEY, 'false');
    const { result } = renderHook(() => useSummaryCardExpanded());
    act(() => result.current.setExpanded(true));
    await waitFor(() => expect(getItem).toHaveBeenCalled());
    expect(result.current.expanded).toBe(true);
  });
});
