/** Category management calls (U7): paths, params and envelope unwrap. */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const get = vi.fn();
const patch = vi.fn();
vi.mock('../../api/http', () => ({
  http: { get: (...a: unknown[]) => get(...a), patch: (...a: unknown[]) => patch(...a) },
}));

import { getCategoryUsage, renameCategory, enableCategory, disableCategory } from '../categoryService';

const row = { id: 9, code: 'CUSTOM_PADEL', label: 'Padel', isActive: true, isBuiltIn: false, isOwn: true };

describe('category management service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    get.mockResolvedValue({ data: { statusCode: 200, data: [row] } });
    patch.mockResolvedValue({ data: { statusCode: 200, data: row } });
  });

  it('should fetch usage including disabled rows when asked', async () => {
    await expect(getCategoryUsage({ includeDisabled: true })).resolves.toEqual([row]);
    expect(get).toHaveBeenCalledWith('/categories/usage', { params: { includeDisabled: 'true' } });
  });

  it('should patch the label on rename', async () => {
    await expect(renameCategory(9, 'Tennis')).resolves.toEqual(row);
    expect(patch).toHaveBeenCalledWith('/categories/9', { label: 'Tennis' });
  });

  it.each([
    ['enable', enableCategory],
    ['disable', disableCategory],
  ])('should patch the %s endpoint', async (action, call) => {
    await expect(call(9)).resolves.toEqual(row);
    expect(patch).toHaveBeenCalledWith(`/categories/9/${action}`);
  });
});
