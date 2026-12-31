import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useCreateGroup } from '../../hooks/useCreateGroup';

const mockPost = vi.fn();
vi.mock('../../api/http', () => ({ http: { post: (...a: unknown[]) => mockPost(...a) } }));

type Args = Parameters<typeof useCreateGroup>[0];
const navigation = { canGoBack: vi.fn(() => true), goBack: vi.fn(), reset: vi.fn() };

const setup = (onCreated = vi.fn()) =>
  renderHook(() => useCreateGroup({ navigation: navigation as unknown as Args['navigation'], themeId: null, onCreated }));

describe('useCreateGroup', () => {
  beforeEach(() => { vi.clearAllMocks(); });

  it('should report the created group', async () => {
    const onCreated = vi.fn();
    mockPost.mockResolvedValue({ data: { data: { id: 9 } } });
    const { result } = setup(onCreated);
    act(() => result.current.setName('Trip'));
    await act(async () => { await result.current.handleCreate(); });
    expect(onCreated).toHaveBeenCalledWith({ id: 9 });
    expect(result.current.loading).toBe(false);
  });

  it('should abort a pending request on unmount', async () => {
    mockPost.mockReturnValue(new Promise(() => {}));
    const { result, unmount } = setup();
    act(() => result.current.setName('Trip'));
    act(() => { void result.current.handleCreate(); });
    unmount();
    expect((mockPost.mock.calls[0]?.[2] as { signal: AbortSignal }).signal.aborted).toBe(true);
  });
});
