/**
 * Translations must be ready as soon as the i18n module is imported. With async
 * loading, an early request (or test) received the raw key, e.g.
 * "RATE_LIMIT.API_EXCEEDED".
 */
import i18next from '../../utils/i18n';

describe('i18n is loaded before the first request', () => {
  it.each(['en', 'fr'])('should translate immediately after import (%s)', (lng) => {
    const message = i18next.t('RATE_LIMIT.API_EXCEEDED', { lng, count: 5 });
    expect(message).not.toBe('RATE_LIMIT.API_EXCEEDED');
    expect(message).toContain('5');
  });
});
