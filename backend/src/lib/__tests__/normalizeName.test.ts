import { normalizeName } from '../normalizeName';

describe('normalizeName', () => {
  it('should map padded, differently cased and spaced variants to one key', () => {
    expect(normalizeName(' Padel  ')).toBe(normalizeName('PADEL'));
    expect(normalizeName('Book   Club')).toBe(normalizeName('book club'));
    expect(normalizeName('Book\tClub')).toBe('book club');
  });

  it('should treat NFD and NFC forms of an accented letter as equal', () => {
    expect(normalizeName('Café')).toBe(normalizeName('Café'));
  });

  it('should keep accented and unaccented names distinct (no accent folding)', () => {
    expect(normalizeName('cafe')).not.toBe(normalizeName('café'));
  });

  it('should return an empty string for whitespace only', () => {
    expect(normalizeName('   ')).toBe('');
  });
});
