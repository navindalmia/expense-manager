/**
 * Issue #214: name inputs drop emojis as they are typed and say so. The vector
 * is shared with the backend rule.
 */

import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import vectors from '../../../../test-vectors/emoji-names.json';
import { stripEmoji } from '../../utils/emoji';
import { getNameInputStrings } from '../../i18n/nameInputStrings';
import TypeAheadDropdown from '../../components/TypeAheadDropdown';
import RenameModal from '../../components/RenameModal';

function byTestId(container: HTMLElement, id: string): HTMLElement | null {
  return document.body.querySelector(`[testid="${id}"]`) ?? container.querySelector(`[testid="${id}"]`);
}

describe('issue #214: stripEmoji', () => {
  it.each(vectors.rejected)('should change $name', ({ value }) => {
    const result = stripEmoji(value);

    expect(result.removed).toBe(true);
    expect(stripEmoji(result.text).removed).toBe(false);
  });

  it.each(vectors.accepted)('should leave $name alone', ({ value }) => {
    expect(stripEmoji(value)).toEqual({ text: value, removed: false });
  });

  it('should keep the surrounding text', () => {
    expect(stripEmoji('Gym \u{1F4AA}\u{1F3FD} 1\uFE0F\u20E3 club').text).toBe('Gym   club');
    expect(stripEmoji('Acme \u00A9\uFE0F').text).toBe('Acme \u00A9');
  });

  it('should have a French hint distinct from the English one', () => {
    expect(getNameInputStrings('fr-FR').emojiRemoved).not.toBe(getNameInputStrings('en-GB').emojiRemoved);
  });
});

const addNew = (): HTMLElement => {
  const { container } = render(
    <TypeAheadDropdown visible title="T" items={[]} onSelect={vi.fn()} onCreateNew={vi.fn()} onClose={vi.fn()} testIDPrefix="x" />
  );
  fireEvent.click(byTestId(container, 'x-add-new-button') as HTMLElement);
  return container;
};

const rename = (): HTMLElement =>
  render(<RenameModal visible title="T" initialName="Old" onSave={vi.fn()} onCancel={vi.fn()} testIDPrefix="x" />).container;

describe.each([
  ['add-new input', addNew, 'x-create-input'],
  ['rename input', rename, 'x-input'],
])('issue #214: %s', (_name, open, inputId) => {
  it('should strip a typed emoji and show the hint until the next clean change', () => {
    const container = open();
    const input = byTestId(container, inputId) as HTMLInputElement;

    fireEvent.change(input, { target: { value: 'Gym\u{1F4AA}' } });
    expect(input.value).toBe('Gym');
    expect(byTestId(container, `${inputId}-emoji-hint`)).not.toBeNull();

    fireEvent.change(input, { target: { value: 'Gyms' } });
    expect(byTestId(container, `${inputId}-emoji-hint`)).toBeNull();
    document.body.innerHTML = '';
  });
});
