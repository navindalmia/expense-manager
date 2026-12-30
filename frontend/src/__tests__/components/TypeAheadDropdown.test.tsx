/** Characterization of TypeAheadDropdown: filter, select, create-then-select and resets. */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import TypeAheadDropdown, { type TypeAheadItem } from '../../components/TypeAheadDropdown';

const find = (id: string): HTMLElement | null =>
  document.body.querySelector(`[testid="${id}"], [data-testid="${id}"]`);
const byId = (id: string): HTMLElement => {
  const el = find(id);
  if (!el) throw new Error(`missing ${id}`);
  return el;
};
const type = (id: string, value: string) => fireEvent.change(byId(id), { target: { value } });
const click = async (id: string) => { await act(async () => { fireEvent.click(byId(id)); }); };
const items: TypeAheadItem[] = [{ id: 1, name: 'Food' }, { id: 2, name: 'Fuel' }];
const setup = (onCreateNew = vi.fn(async (name: string): Promise<TypeAheadItem> => ({ id: 9, name }))) => {
  const onSelect = vi.fn();
  const onClose = vi.fn();
  render(
    <TypeAheadDropdown visible title="T" items={items} selectedId={2} onSelect={onSelect} onCreateNew={onCreateNew} onClose={onClose} testIDPrefix="x" />,
  );
  return { onSelect, onClose, onCreateNew };
};

describe('TypeAheadDropdown', () => {
  beforeEach(() => cleanup());

  it('should filter case-insensitively, mark the selection, and select then close', async () => {
    const { onSelect, onClose } = setup();
    expect(byId('x-option-2').textContent).toBe('✓ Fuel');
    type('x-filter-input', 'FOO');
    expect(find('x-option-2')).toBeNull();
    await click('x-option-1');
    expect(onSelect).toHaveBeenCalledWith(items[0]);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect((byId('x-filter-input') as HTMLInputElement).value).toBe('');
  });

  it('should create the trimmed name, select it and close', async () => {
    const { onSelect, onClose, onCreateNew } = setup();
    await click('x-add-new-button');
    await click('x-create-submit-button');
    expect(onCreateNew).not.toHaveBeenCalled();
    type('x-create-input', '  Rent ');
    await click('x-create-submit-button');
    expect(onCreateNew).toHaveBeenCalledWith('Rent');
    expect(onSelect).toHaveBeenCalledWith({ id: 9, name: 'Rent' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(find('x-create-input')).toBeNull();
  });

  it('should keep the typed name with an inline error, and clear both on Back', async () => {
    const { onSelect, onClose } = setup(vi.fn(async () => { throw new Error('exists'); }));
    await click('x-add-new-button');
    type('x-create-input', 'Food');
    await click('x-create-submit-button');
    expect(document.body.textContent).toContain('exists');
    expect((byId('x-create-input') as HTMLInputElement).value).toBe('Food');
    expect(onSelect).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    await click('x-create-back-button');
    await click('x-add-new-button');
    expect(document.body.textContent).not.toContain('exists');
    expect((byId('x-create-input') as HTMLInputElement).value).toBe('');
  });

  it('should reset the create form when closed with Done', async () => {
    const { onClose } = setup();
    await click('x-add-new-button');
    type('x-create-input', 'Abc');
    await click('x-modal-close-button');
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(find('x-create-input')).toBeNull();
  });
});
