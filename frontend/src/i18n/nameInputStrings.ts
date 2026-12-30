/**
 * Name input hints (EN + FR). The frontend has no i18n layer yet, so the locale
 * is taken from the device.
 */
import { isFrenchLocale } from './resolveLocale';

interface NameInputStrings {
  emojiRemoved: string;
}

const en: NameInputStrings = { emojiRemoved: 'Emojis are not allowed in names.' };

const fr: NameInputStrings = { emojiRemoved: 'Les emojis ne sont pas autorisés dans les noms.' };

export function getNameInputStrings(locale?: string): NameInputStrings {
  return isFrenchLocale(locale) ? fr : en;
}
