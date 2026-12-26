/**
 * Name normalization for duplicate detection (PROJECT_MEMORY/03-CODING_PATTERNS.md, "Text"):
 * Unicode NFC, trim, collapse inner whitespace, case-fold. No accent folding, so
 * `cafe` and `café` stay distinct.
 */
export function normalizeName(name: string): string {
  return name.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}
