/**
 * Issue #214: stripping invisible characters from a stored label must not break
 * ZWNJ/ZWJ script text. Emoji sequences are rejected (owner rule).
 */
import * as categoryService from '../../services/categoryService';
import { validateCreateCategoryInput } from '../../schemas/categorySchema';
import prisma from '../../lib/prisma';

jest.mock('../../lib/prisma');

const EMOJI: [string, string][] = [
  ['family emoji', '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}'],
  ['rainbow flag', '\u{1F3F3}\uFE0F\u200D\u{1F308}'],
  ['subdivision flag', '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}'],
];

const KEPT: [string, string][] = [
  ['Persian ZWNJ', '\u0645\u06CC\u200C\u0631\u0648\u0645'],
  ['Indic ZWJ', '\u0915\u094D\u200D\u0937'],
];

const REMOVED = ['\u200B', '\uFEFF', '\u2060', '\u180E', '\u200E', '\u200F', '\u202E', '\u2066'];

describe('issue #214: invisible characters in stored labels', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (prisma.category.findMany as jest.Mock).mockResolvedValue([]);
    (prisma.category.create as jest.Mock).mockImplementation(({ data }) =>
      Promise.resolve({ id: 1, isActive: true, ...data })
    );
  });

  it.each(KEPT)('should keep the %s intact through validation and insert', async (_name, label) => {
    const parsed = validateCreateCategoryInput({ label });
    await categoryService.createCategory(1, parsed.label);

    expect(parsed.label).toBe(label);
    expect((prisma.category.create as jest.Mock).mock.calls[0][0].data.label).toBe(label);
  });

  it.each(EMOJI)('should reject the %s', (_name, label) => {
    expect(() => validateCreateCategoryInput({ label })).toThrow('VALIDATION.NO_EMOJI');
  });

  it.each(REMOVED)('should still remove %j from the stored label', async (char) => {
    expect(validateCreateCategoryInput({ label: `Fo${char}od` }).label).toBe('Food');

    await categoryService.createCategory(1, `Fo${char}od`);

    expect((prisma.category.create as jest.Mock).mock.calls[0][0].data.label).toBe('Food');
  });

  it.each(['\u200D', '\u200C \u200D', '\u{E0067}\u{E007F}'])('should reject %j as having nothing visible', (label) => {
    expect(() => validateCreateCategoryInput({ label })).toThrow('Category label is required');
  });
});
