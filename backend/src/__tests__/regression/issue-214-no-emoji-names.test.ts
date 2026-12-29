/**
 * Issue #214: category, theme and label names must not contain emojis, while
 * every script, its joiners and ordinary symbols stay accepted.
 */
import { readFileSync } from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import { validateCreateCategoryInput } from '../../schemas/categorySchema';
import { validateThemeNameInput } from '../../schemas/themeSchema';
import { validateLabelNameInput } from '../../schemas/labelSchema';
import { errorHandler } from '../../middlewares/errorHandler';
import i18next from '../../utils/i18n';

interface Vector {
  name: string;
  value: string;
}

const vectors = JSON.parse(
  readFileSync(path.join(__dirname, '../../../../test-vectors/emoji-names.json'), 'utf8')
) as { rejected: Vector[]; accepted: Vector[] };

// Create and rename share one schema for themes and labels.
const schemas: [string, (value: string) => unknown][] = [
  ['category', (label) => validateCreateCategoryInput({ label })],
  ['theme', (name) => validateThemeNameInput({ name })],
  ['label', (name) => validateLabelNameInput({ name })],
];

function respond(value: string, language: string): { status: number; error: string } {
  const sent = { status: 0, error: '' };
  const res = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    json(body: { error: string }) {
      sent.error = body.error;
      return this;
    },
  } as unknown as Response;
  try {
    validateLabelNameInput({ name: value });
  } catch (error) {
    errorHandler(error, { language } as unknown as Request, res, () => undefined);
  }
  return sent;
}

describe.each(schemas)('issue #214: %s names', (_kind, validate) => {
  it.each(vectors.rejected)('should reject $name', ({ value }) => {
    expect(() => validate(value)).toThrow('VALIDATION.NO_EMOJI');
  });

  it.each(vectors.accepted)('should accept $name', ({ value }) => {
    expect(() => validate(value)).not.toThrow();
  });
});

describe('issue #214: emoji rejection response', () => {
  beforeAll(async () => {
    if (!i18next.isInitialized) {
      await new Promise<void>((resolve) => i18next.on('initialized', () => resolve()));
    }
    await i18next.loadLanguages(['en', 'fr']);
  });

  it.each([
    ['en', 'Emojis are not allowed in names.'],
    ['fr', 'Les emojis ne sont pas autorisés dans les noms.'],
  ])('should answer 400 with the %s message', (language, message) => {
    expect(respond('Trip \u{1F600}', language)).toEqual({ status: 400, error: message });
  });
});
