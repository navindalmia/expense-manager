import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { Alert } from 'react-native';
import CreateGroupScreen from '../CreateGroupScreen';

const mockPost = vi.fn();
const mockGetThemes = vi.fn();
vi.mock('../../api/http', () => ({ http: { post: (...a: unknown[]) => mockPost(...a) } }));
vi.mock('../../services/themeService', () => ({ getThemes: () => mockGetThemes(), createTheme: vi.fn() }));
vi.mock('../../components/AddMemberModal', () => ({
  default: ({ visible, onClose, onMemberAdded }: { visible?: boolean; onClose: () => void; onMemberAdded: () => void }) =>
    visible ? (
      <div>
        <button id="modal-close" onClick={onClose}>close</button>
        <button id="modal-added" onClick={onMemberAdded}>added</button>
      </div>
    ) : null,
}));
vi.mock('../../components/CurrencyPicker', () => ({ default: () => null }));

const byId = (id: string): HTMLElement => document.querySelector(`[testid="${id}"]`) as HTMLElement;
const type = (id: string, value: string): void => { fireEvent.change(byId(id), { target: { value } }); };
const create = async (): Promise<void> => { await act(async () => { fireEvent.click(byId('create-button')); }); };
const nav = { goBack: vi.fn(), canGoBack: vi.fn(() => true), reset: vi.fn() };

const renderScreen = async (): Promise<void> => {
  const props = { navigation: nav, route: { key: 'k', name: 'CreateGroup' } } as unknown as React.ComponentProps<typeof CreateGroupScreen>;
  await act(async () => { render(<CreateGroupScreen {...props} />); });
};

describe('CreateGroupScreen characterization', () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    mockGetThemes.mockResolvedValue([{ id: 3, name: 'Trip theme' }]);
    mockPost.mockResolvedValue({ data: { data: { id: 7, name: 'Trip' } } });
  });

  it.each([
    ['group-name-input', '   ', 'Group name is required'],
    ['group-name-input', 'x'.repeat(101), 'Group name must be less than 100 characters'],
    ['group-description-input', 'x'.repeat(501), 'Description must be less than 500 characters'],
  ])('should block creating on invalid %s', async (id, value, message) => {
    await renderScreen();
    type('group-name-input', 'Trip');
    type(id, value);
    await create();
    expect(document.body.textContent).toContain(message);
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('should post trimmed values and the chosen theme', async () => {
    await renderScreen();
    type('group-name-input', '  Trip ');
    type('group-description-input', ' fun ');
    fireEvent.click(byId('group-theme-picker-button'));
    fireEvent.click(byId('group-theme-option-3'));
    expect(byId('group-theme-picker-button').textContent).toBe('Trip theme');
    await create();
    expect(mockPost.mock.calls[0]?.[0]).toBe('/groups');
    expect(mockPost.mock.calls[0]?.[1]).toEqual({ name: 'Trip', description: 'fun', currency: 'GBP', themeId: 3 });
  });

  it('should alert when the create request fails', async () => {
    mockPost.mockRejectedValue(new Error('down'));
    await renderScreen();
    type('group-name-input', 'Trip');
    await create();
    expect(Alert.alert).toHaveBeenCalledWith('Error', 'down');
    expect(byId('create-button').textContent).toBe('Create');
  });

  it.each([
    ['#modal-close', 'Group created!'],
    ['#modal-added', 'Group created! Members invited.'],
  ])('should confirm and go back after %s', async (selector, message) => {
    await renderScreen();
    type('group-name-input', 'Trip');
    await create();
    fireEvent.click(document.querySelector(selector) as Element);
    expect(Alert.alert).toHaveBeenCalledWith('Success', message, expect.any(Array));
    const buttons = vi.mocked(Alert.alert).mock.calls[0]?.[2] as Array<{ onPress?: () => void }>;
    buttons[0]?.onPress?.();
    expect(nav.goBack).toHaveBeenCalledTimes(1);
  });

  it('should show the fixed texts and the description counter', async () => {
    await renderScreen();
    type('group-description-input', 'abc');
    const text = document.body.textContent ?? '';
    for (const expected of ['Group Name *', 'Description (Optional)', '3/500', 'Default Currency', 'Theme (optional)',
      'Select theme...', 'Cancel', 'Create']) {
      expect(text).toContain(expected);
    }
    expect(byId('group-name-input').getAttribute('placeholder')).toBe('e.g., March 2024, Paris Trip');
    expect(byId('group-description-input').getAttribute('placeholder')).toBe('What is this group for?');
  });
});
