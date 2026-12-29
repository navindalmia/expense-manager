/** Rules shared by the category, theme and label name schemas (create and rename). */

import { z } from 'zod';
import { containsEmoji } from '../lib/emoji';

/** i18n key; errorHandler shows its translation instead of the generic validation message. */
export const NO_EMOJI_KEY = 'VALIDATION.NO_EMOJI';

export function withoutEmoji<T extends z.ZodType<string>>(schema: T): T {
  return schema.refine((value) => !containsEmoji(value), NO_EMOJI_KEY);
}
