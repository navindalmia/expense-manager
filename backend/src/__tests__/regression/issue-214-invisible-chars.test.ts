/**
 * Issue #214 (#2): zero-width / format characters must not create blank-looking or
 * twin categories.
 */
import { normalizeName } from '../../lib/normalizeName';
import { validateCreateCategoryInput } from '../../schemas/categorySchema';
import * as categoryService from '../../services/categoryService';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

// Shared vector: keep byte-identical with the frontend categoryOptions test.
const NORMALIZE_VECTOR: ReadonlyArray<readonly [string, string]> = [
  ['Food', 'food'],
  ['\u200BFood', 'food'],
  ['Fo\u200Cod\u200D', 'food'],
  ['\u2060 Food \uFEFF', 'food'],
  ['\u180EFood', 'food'],
  ['  Food   Court ', 'food court'],
  ['\u200B', ''],
  ['\u200B\u200C\u200D\u2060\uFEFF\u180E ', ''],
];

describe('issue #214: invisible characters in category labels', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it.each(NORMALIZE_VECTOR)('should normalize %j to %j', (input, expected) => {
    expect(normalizeName(input)).toBe(expected);
  });

  it('should reject a label made only of a zero-width space in the schema', () => {
    expect(() => validateCreateCategoryInput({ label: '\u200B' })).toThrow('Category label is required');
  });

  it('should strip invisible characters from an accepted label', () => {
    expect(validateCreateCategoryInput({ label: '\u200BFood' }).label).toBe('Food');
  });

  it('should throw CATEGORY.LABEL_REQUIRED 400 and never insert for an invisible-only label', async () => {
    await expect(categoryService.createCategory(1, '\u200B\u2060')).rejects.toMatchObject({
      statusCode: 400,
      message: 'CATEGORY.LABEL_REQUIRED',
    });
    expect(prisma.category.create).not.toHaveBeenCalled();
  });
});
