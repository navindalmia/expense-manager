/** Characterization of RenameModal's Cancel/Save row and save lifecycle. */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, cleanup, fireEvent, act } from '@testing-library/react';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import RenameModal from '../../components/RenameModal';

const byId = (id: string): HTMLElement => {
  const el = document.body.querySelector(`[testid="${id}"], [data-testid="${id}"]`);
  if (!el) throw new Error(`missing ${id}`);
  return el as HTMLElement;
};
const setup = (onSave = vi.fn(async (): Promise<void> => {}), initialName = 'Old') => {
  const onCancel = vi.fn();
  render(<RenameModal visible title="T" initialName={initialName} onSave={onSave} onCancel={onCancel} testIDPrefix="x" />);
  return { onSave, onCancel };
};
const type = (value: string) => fireEvent.change(byId('x-input'), { target: { value } });

describe('RenameModal', () => {
  beforeEach(() => cleanup());

  it('should save the trimmed name', async () => {
    const { onSave } = setup();
    type('  New  ');
    await act(async () => { fireEvent.click(byId('x-save-button')); });
    expect(onSave).toHaveBeenCalledWith('New');
  });

  it('should not save a blank name', async () => {
    const { onSave } = setup();
    type('   ');
    await act(async () => { fireEvent.click(byId('x-save-button')); });
    expect(onSave).not.toHaveBeenCalled();
  });

  it('should cancel', () => {
    const { onCancel } = setup();
    fireEvent.click(byId('x-cancel-button'));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('should keep the typed name and show the error when saving is rejected', async () => {
    setup(vi.fn(async () => { throw new Error('taken'); }));
    type('Dup');
    await act(async () => { fireEvent.click(byId('x-save-button')); });
    expect(byId('x-error').textContent).toBe('taken');
    expect((byId('x-input') as HTMLInputElement).value).toBe('Dup');
    type('Dup2');
    expect(document.body.querySelector('[testid="x-error"], [data-testid="x-error"]')).toBeNull();
  });

  it('should ignore Cancel and a second Save while saving', async () => {
    let done!: () => void;
    const { onSave, onCancel } = setup(vi.fn(() => new Promise<void>((r) => { done = r; })));
    await act(async () => { fireEvent.click(byId('x-save-button')); });
    fireEvent.click(byId('x-save-button'));
    fireEvent.click(byId('x-cancel-button'));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
    await act(async () => done());
  });
});
