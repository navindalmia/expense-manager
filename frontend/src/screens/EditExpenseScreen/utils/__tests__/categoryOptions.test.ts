import { describe, it, expect } from 'vitest';
import { buildCategoryOptions } from '../categoryOptions';

const food = { id: 1, code: 'FOOD', label: 'Food' };
const padel = { id: 20, code: 'CUSTOM_PADEL', label: 'Padel' };
const goneDisabled = { id: 30, code: 'CUSTOM_OLD', label: 'Old', isActive: false };

describe('buildCategoryOptions', () => {
  it('should add the expense\'s current category to the display list when the fetched set lacks it', () => {
    const { displayCategories, pickerCategories } = buildCategoryOptions([food], [], goneDisabled);

    expect(displayCategories.find((c) => c.id === 30)?.label).toBe('Old');
    expect(pickerCategories.map((c) => c.id)).toEqual([1]);
  });

  it('should offer an active current category that the fetched set lacks', () => {
    const { pickerCategories } = buildCategoryOptions([food], [], padel);

    expect(pickerCategories.map((c) => c.id)).toEqual([1, 20]);
  });

  it('should not append a created category twice when the server returned an existing row', () => {
    const { pickerCategories } = buildCategoryOptions([food, padel], [padel], null);

    expect(pickerCategories.map((c) => c.id)).toEqual([1, 20]);
  });

  it('should list a shared name once, with the current row in place of the twin', () => {
    const twin = { id: 31, code: 'CUSTOM_PADEL_2', label: ' padel ' };
    const { pickerCategories, displayCategories } = buildCategoryOptions([food, padel], [], twin);

    expect(pickerCategories.map((c) => c.id)).toEqual([1, 31]);
    expect(displayCategories.find((c) => c.id === 31)).toBeDefined();
  });

  it('should return only fetched plus created extras when there is no current category', () => {
    const { displayCategories } = buildCategoryOptions([food], [padel], null);

    expect(displayCategories.map((c) => c.id)).toEqual([1, 20]);
  });
});
