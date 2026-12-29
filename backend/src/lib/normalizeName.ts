/**
 * Name normalization for duplicate detection (PROJECT_MEMORY/03-CODING_PATTERNS.md, "Text"):
 * strip invisible/format characters, Unicode NFC, trim, collapse inner whitespace,
 * case-fold. No accent folding, so `cafe` and `café` stay distinct.
 */

/**
 * Format/invisible characters (zero-width space/joiners, word joiner, BOM, Mongolian
 * vowel separator, any \p{Cf}) survive trim(). Keep identical to the frontend nameKey.
 */
export const INVISIBLE_CHARS = /[\p{Cf}\u180E\u200B-\u200D\u2060\uFEFF]/gu;

function stripInvisible(value: string): string {
  return value.replace(INVISIBLE_CHARS, '');
}

/** ZWNJ, ZWJ and tag characters shape emoji sequences, flags and Persian/Indic text. */
const MEANINGFUL_INVISIBLE = /[\u200C\u200D\u{E0020}-\u{E007F}]/u;

/** For values that are stored; comparison keys use stripInvisible, which keeps nothing. */
export function stripInvisibleForStorage(value: string): string {
  return value
    .replace(INVISIBLE_CHARS, (char) => (MEANINGFUL_INVISIBLE.test(char) ? char : ''))
    .normalize('NFC');
}

/** Ignorable characters that are not format characters (variation selectors, fillers). Comparison only. */
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/gu;

export function normalizeName(name: string): string {
  return stripInvisible(name).replace(IGNORABLE, '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}
