/**
 * Issue #214 (#2): the frontend nameKey must match the backend normalizeName on invisible
 * characters, so the picker de-dup and the server agree.
 */
import { describe, it, expect } from 'vitest';
import { nameKey } from '../../screens/EditExpenseScreen/utils/categoryOptions';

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

describe('issue #214: nameKey invisible characters', () => {
  it.each(NORMALIZE_VECTOR)('should normalize %j to %j', (input, expected) => {
    expect(nameKey(input)).toBe(expected);
  });
});
