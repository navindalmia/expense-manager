/**
 * Name normalization for duplicate detection (PROJECT_MEMORY/03-CODING_PATTERNS.md, "Text"):
 * strip invisible/format characters, Unicode NFC, trim, collapse inner whitespace,
 * case-fold. No accent folding, so `cafe` and `café` stay distinct.
 */

/**
 * Format/invisible characters (zero-width space/joiners, word joiner, BOM, Mongolian
 * vowel separator, any \p{Cf}) survive trim(). Keep identical to the frontend nameKey.
 */
export const INVISIBLE_CHARS = /[\p{Cf}᠎​-‍⁠﻿]/gu;

export function stripInvisible(value: string): string {
  return value.replace(INVISIBLE_CHARS, '');
}

export function normalizeName(name: string): string {
  return stripInvisible(name).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}
