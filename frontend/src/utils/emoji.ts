/**
 * Emoji removal for category, theme and label name inputs. The definition is a
 * mirror of backend lib/emoji.ts: keep identical.
 */

// A pictograph counts only if Unicode also calls it an emoji: older tables flag
// text symbols such as stars and music notes as pictographic. Copyright, registered,
// trademark, doubled punctuation and these arrows are ordinary symbols without VS16.
const PLAIN_SYMBOLS = '\\u00A9\\u00AE\\u203C\\u2049\\u2122\\u2194-\\u2199\\u21A9\\u21AA';
const PICTOGRAPH = `(?=\\p{Emoji})(?![${PLAIN_SYMBOLS}])\\p{Extended_Pictographic}`;
const EMOJI_PART = [
  '[#*0-9]\\uFE0F?\\u20E3', // keycap
  PICTOGRAPH,
  '\\p{Regional_Indicator}',
  '\\p{Emoji_Modifier}',
  '[\\u{E0020}-\\u{E007F}]', // subdivision flag tags
  '\\uFE0F',
].join('|');
// A ZWJ counts only when it follows an emoji part, so Persian and Indic joiners survive.
const EMOJI = new RegExp(`(?:${EMOJI_PART})(?:\\u200D*(?:${EMOJI_PART}))*\\u200D*`, 'gu');

export function stripEmoji(value: string): { text: string; removed: boolean } {
  let text = value;
  // Removing one sequence can join the halves of another (a digit and its keycap mark).
  while (text.search(EMOJI) !== -1) {
    text = text.replace(EMOJI, '');
  }
  return { text, removed: text !== value };
}
