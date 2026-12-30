import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { Alert, Linking } from 'react-native';
import AddMemberModal from '../AddMemberModal';
import type { Group } from '../../services/groupService';

const mockAdd = vi.fn();
const mockRemove = vi.fn();
vi.mock('../../services/groupService', () => ({
  addMemberByEmail: (...args: unknown[]) => mockAdd(...args),
  removeMemberFromGroup: (...args: unknown[]) => mockRemove(...args),
}));

const group = { id: 1, name: 'Flat', members: [{ id: 2, name: 'Bob', email: 'bob@test.com' }] } as unknown as Group;
const byId = (id: string): HTMLElement => document.querySelector(`[testid="${id}"]`) as HTMLElement;

const confirmRemove = async (): Promise<void> => {
  fireEvent.click(byId('add-member-remove-button-2'));
  const buttons = vi.mocked(Alert.alert).mock.calls[0]?.[2] as Array<{ text: string; onPress?: () => unknown }>;
  await act(async () => { await buttons.find((b) => b.text === 'Remove')?.onPress?.(); });
};

describe('AddMemberModal characterization', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('should alert with the service message when removing a member fails', async () => {
    mockRemove.mockRejectedValue(new Error('nope'));
    const onMemberAdded = vi.fn();
    render(<AddMemberModal visible group={group} onClose={vi.fn()} onMemberAdded={onMemberAdded} />);
    await confirmRemove();
    expect(Alert.alert).toHaveBeenLastCalledWith('Error', 'Failed to remove member: nope');
    expect(onMemberAdded).not.toHaveBeenCalled();
    expect((byId('add-member-remove-button-2') as HTMLButtonElement).disabled).toBe(false);
  });

  it('should disable Remove and Share while a removal is pending', async () => {
    mockRemove.mockReturnValue(new Promise(() => {}));
    render(<AddMemberModal visible group={group} onClose={vi.fn()} onMemberAdded={vi.fn()} />);
    fireEvent.click(byId('add-member-remove-button-2'));
    const buttons = vi.mocked(Alert.alert).mock.calls[0]?.[2] as Array<{ text: string; onPress?: () => unknown }>;
    act(() => { buttons.find((b) => b.text === 'Remove')?.onPress?.(); });
    expect((byId('add-member-remove-button-2') as HTMLButtonElement).disabled).toBe(true);
    expect((byId('add-member-whatsapp-share-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('should alert when sharing with no group', async () => {
    render(<AddMemberModal visible group={null} onClose={vi.fn()} onMemberAdded={vi.fn()} />);
    await act(async () => { fireEvent.click(byId('add-member-whatsapp-share-button')); });
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'No group selected');
    expect(Linking.openURL).not.toHaveBeenCalled();
  });

  it('should ask for an email when only spaces are submitted and clear the error on typing', () => {
    render(<AddMemberModal visible group={group} onClose={vi.fn()} onMemberAdded={vi.fn()} />);
    const input = byId('add-member-email-input');
    fireEvent.change(input, { target: { value: 'bad' } });
    fireEvent.click(byId('add-member-add-button'));
    expect(document.body.textContent).toContain('✕ Please enter a valid email address');
    fireEvent.change(input, { target: { value: 'bad@' } });
    expect(document.body.textContent).not.toContain('Please enter a valid email address');
    expect(mockAdd).not.toHaveBeenCalled();
  });

  it('should show the fixed texts', () => {
    render(<AddMemberModal visible group={group} onClose={vi.fn()} onMemberAdded={vi.fn()} />);
    const text = document.body.textContent ?? '';
    for (const expected of ['Add Members', 'Invite people to join "Flat"', 'Email Address', 'Group Members (1)', 'Close']) {
      expect(text).toContain(expected);
    }
  });

  it('should call onClose from the Close button', async () => {
    const onClose = vi.fn();
    render(<AddMemberModal visible group={group} onClose={onClose} onMemberAdded={vi.fn()} />);
    fireEvent.click(byId('add-member-close-button'));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
