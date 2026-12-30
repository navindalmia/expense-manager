import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSuccessNotice, SUCCESS_NOTICE_MS } from '../../hooks/useSuccessNotice';
import type { Group } from '../../services/groupService';

const group = { id: 1 } as Group;

describe('useSuccessNotice', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('should notify with the pending group only after the delay', () => {
    vi.useFakeTimers();
    const onElapsed = vi.fn();
    const notify = vi.fn();
    const { result } = renderHook(() => useSuccessNotice());
    act(() => result.current.schedule(group, onElapsed, notify));
    expect(result.current.success).toBe(true);
    act(() => { vi.advanceTimersByTime(SUCCESS_NOTICE_MS - 1); });
    expect(notify).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(notify).toHaveBeenCalledWith(group);
    expect(onElapsed).toHaveBeenCalledTimes(1);
    expect(result.current.success).toBe(false);
  });

  it('should not notify after the timer is cancelled or the pending group dropped', () => {
    vi.useFakeTimers();
    const notify = vi.fn();
    const { result } = renderHook(() => useSuccessNotice());
    act(() => result.current.schedule(group, vi.fn(), notify));
    act(() => { result.current.cancelTimer(); vi.runAllTimers(); });
    act(() => result.current.schedule(group, vi.fn(), notify));
    act(() => { result.current.pendingResultRef.current = null; vi.runAllTimers(); });
    expect(notify).not.toHaveBeenCalled();
  });
});
