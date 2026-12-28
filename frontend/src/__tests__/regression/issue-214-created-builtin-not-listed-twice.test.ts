/**
 * Issue #214: create-by-name can return a built-in hidden behind the user's own
 * same-named row; the picker must still show the name once.
 */
import { describe, it, expect } from 'vitest';
import { buildCategoryOptions, nameKey } from '../../screens/EditExpenseScreen/utils/categoryOptions';

const OWN = { id: 40, code: 'CUSTOM_FOOD', label: 'food' };
const BUILT_IN = { id: 1, code: 'FOOD', label: 'Food' };

describe('issue #214: created category with a listed name', () => {
  it('should replace the listed row once selected instead of adding a second', () => {
    const { pickerCategories } = buildCategoryOptions([OWN], [BUILT_IN], null, [BUILT_IN], BUILT_IN.id);

    expect(pickerCategories.map((c) => c.id)).toEqual([BUILT_IN.id]);
  });

  it('should ignore invisible characters the backend ignores', () => {
    expect(nameKey('Fo\u034Fod\uFE00\u3164')).toBe('food');
  });
});
