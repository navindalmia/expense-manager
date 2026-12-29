import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../api/http', () => ({ http: { get: vi.fn(), post: vi.fn() } }));

import { http } from '../../api/http';
import { getCategories, createCategory } from '../categoryService';

const dto = { id: 20, code: 'CUSTOM_PADEL', label: 'Padel', isActive: true, isBuiltIn: false, isOwn: false };

describe('frontend categoryService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('should unwrap the response envelope and request the group set when groupId is given', async () => {
    vi.mocked(http.get).mockResolvedValue({ data: { statusCode: 200, data: [dto] } });

    const result = await getCategories(7);

    expect(http.get).toHaveBeenCalledWith('/categories', { params: { groupId: 7 } });
    expect(result).toEqual([dto]);
  });

  it('should send no groupId param when none is given', async () => {
    vi.mocked(http.get).mockResolvedValue({ data: { statusCode: 200, data: [] } });

    await getCategories();

    expect(http.get).toHaveBeenCalledWith('/categories', { params: {} });
  });

  it('should post the label and groupId and unwrap the created (or existing) category', async () => {
    vi.mocked(http.post).mockResolvedValue({ data: { statusCode: 201, data: dto } });

    const result = await createCategory('padel ', 7);

    expect(http.post).toHaveBeenCalledWith('/categories', { label: 'padel ', groupId: 7 });
    expect(result).toEqual(dto);
  });

  it('should omit groupId from the body when not given', async () => {
    vi.mocked(http.post).mockResolvedValue({ data: { statusCode: 201, data: dto } });

    await createCategory('Padel');

    expect(http.post).toHaveBeenCalledWith('/categories', { label: 'Padel' });
  });
});
