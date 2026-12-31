import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useThemes } from '../../hooks/useThemes';

const mockGet = vi.fn();
const mockCreate = vi.fn();
vi.mock('../../services/themeService', () => ({
  getThemes: () => mockGet(),
  createTheme: (...a: unknown[]) => mockCreate(...a),
}));

describe('useThemes', () => {
  beforeEach(() => {
    mockGet.mockReset().mockResolvedValue([{ id: 1, name: 'A' }]);
    mockCreate.mockReset().mockResolvedValue({ id: 2, name: 'B' });
  });

  it('should fetch only while active', async () => {
    const { result, rerender } = renderHook(({ active }) => useThemes(active), { initialProps: { active: false } });
    expect(mockGet).not.toHaveBeenCalled();
    rerender({ active: true });
    await waitFor(() => expect(result.current.themes).toHaveLength(1));
  });

  it('should append a created theme and return it', async () => {
    const { result } = renderHook(() => useThemes(true));
    await waitFor(() => expect(result.current.themes).toHaveLength(1));
    await act(async () => {
      await expect(result.current.createAndAdd('B')).resolves.toEqual({ id: 2, name: 'B' });
    });
    expect(result.current.themes.map((t) => t.name)).toEqual(['A', 'B']);
  });
});
