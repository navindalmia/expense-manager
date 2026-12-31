import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { Alert } from 'react-native';
import EditGroupModal from '../EditGroupModal';
import type { Group } from '../../services/groupService';

const mockUpdate = vi.fn();
vi.mock('../../services/groupService', () => ({
  updateGroup: (...args: unknown[]) => mockUpdate(...args),
  deleteGroup: vi.fn(),
}));
vi.mock('../../services/themeService', () => ({ getThemes: vi.fn().mockResolvedValue([]), createTheme: vi.fn() }));
vi.mock('../CurrencyPicker', () => ({ default: () => null }));

const group = {
  id: 4,
  name: 'Flat',
  description: ' old ',
  currency: { id: 1, code: 'EUR', label: 'Euro' },
  members: [],
} as unknown as Group;
const byId = (id: string): HTMLElement => document.querySelector(`[testid="${id}"]`) as HTMLElement;
const type = (id: string, value: string): void => { fireEvent.change(byId(id), { target: { value } }); };
const save = async (): Promise<void> => { await act(async () => { fireEvent.click(byId('edit-group-save-button')); }); };

describe('EditGroupModal characterization', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();
  const renderModal = (): void => {
    render(<EditGroupModal visible group={group} onClose={onClose} onSuccess={onSuccess} />);
  };

  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it.each([
    ['edit-group-name-input', '   ', 'Group name is required'],
    ['edit-group-name-input', 'x'.repeat(101), 'Group name must be less than 100 characters'],
    ['edit-group-description-input', 'x'.repeat(501), 'Description must be less than 500 characters'],
  ])('should block saving on invalid %s', async (id, value, message) => {
    renderModal();
    type(id, value);
    await save();
    expect(document.body.textContent).toContain(message);
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('should save trimmed values, then call onSuccess and onClose', async () => {
    mockUpdate.mockResolvedValue({ ...group, name: 'New' });
    renderModal();
    type('edit-group-name-input', '  New  ');
    await save();
    expect(mockUpdate).toHaveBeenCalledWith(4, { name: 'New', description: 'old', currency: 'EUR', themeId: undefined });
    expect(onSuccess).toHaveBeenCalledWith({ ...group, name: 'New' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('should alert and stay open when saving fails', async () => {
    mockUpdate.mockRejectedValue(new Error('down'));
    renderModal();
    await save();
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'down');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('should show the fixed texts', () => {
    renderModal();
    const text = document.body.textContent ?? '';
    for (const expected of ['Edit Group', 'Group Settings', 'Group Name', 'Description', 'Currency', 'Theme (optional)',
      'Select theme...', '👥 Members (0)', 'Click the button below to invite members to this group by email',
      '+ Add or Invite Members', 'Cancel', 'Save Changes']) {
      expect(text).toContain(expected);
    }
  });
});
