/**
 * ManageMasterDataScreen: the config-driven list behind Manage Categories (U7).
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { Alert } from 'react-native';
import ManageMasterDataScreen, { type ManageMasterDataStrings } from '../ManageMasterDataScreen';

let refocus: () => void = () => undefined;

vi.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => {
    refocus = cb;
    React.useEffect(cb, [cb]);
  },
}));

interface Row {
  id: number;
  isActive: boolean;
  title: string;
  mine: boolean;
}

const strings: ManageMasterDataStrings = {
  loading: 'Loading things...',
  empty: 'Nothing here',
  disabledTag: 'Off',
  edit: 'Change',
  disable: 'Stop',
  enable: 'Start',
  errorTitle: 'Oops',
  renameTitle: 'Rename Thing',
  save: 'Keep',
  cancel: 'Drop',
  namePlaceholder: 'Thing name',
  editLabel: (n) => `Change ${n}`,
  disableLabel: (n) => `Stop ${n}`,
  enableLabel: (n) => `Start ${n}`,
};

const rows: Row[] = [
  { id: 1, title: 'Fixed', isActive: true, mine: false },
  { id: 2, title: 'Padel', isActive: true, mine: true },
  { id: 3, title: 'Squash', isActive: false, mine: true },
];

const load = vi.fn<() => Promise<Row[]>>();
const rename = vi.fn<(id: number, name: string) => Promise<Partial<Row>>>();
const disable = vi.fn<(id: number) => Promise<unknown>>();
const enable = vi.fn<(id: number) => Promise<unknown>>();

function renderScreen(): HTMLElement {
  return render(
    <ManageMasterDataScreen<Row>
      load={load}
      rename={rename}
      disable={disable}
      enable={enable}
      getName={(r) => r.title}
      renderSubtitle={(r) => `sub ${r.id}`}
      canManage={(r) => r.mine}
      strings={strings}
      testIDPrefix="manage-things"
    />
  ).container;
}

const q = (c: HTMLElement, id: string): HTMLElement | null => c.querySelector(`[testid="${id}"]`);
const get = (c: HTMLElement, id: string): HTMLElement => {
  const el = q(c, id);
  if (!el) throw new Error(`missing ${id}`);
  return el;
};

describe('ManageMasterDataScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    load.mockResolvedValue(rows);
  });

  it('should show loading then each row with its subtitle', async () => {
    renderScreen();
    expect(screen.getByText('Loading things...')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    expect(screen.getByText('sub 2')).toBeTruthy();
  });

  it('should hide actions when the row cannot be managed', async () => {
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Fixed')).toBeTruthy());
    expect(q(c, 'manage-things-edit-1')).toBeNull();
    expect(q(c, 'manage-things-disable-1')).toBeNull();
    expect(q(c, 'manage-things-edit-2')).not.toBeNull();
  });

  it('should tag a disabled row and offer Enable', async () => {
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Squash')).toBeTruthy());
    expect(get(c, 'manage-things-disabled-tag-3').textContent).toBe('Off');
    expect(q(c, 'manage-things-disable-3')).toBeNull();
    expect(q(c, 'manage-things-enable-3')).not.toBeNull();
  });

  it('should give row actions accessibility roles and labels', async () => {
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    for (const [id, label] of [
      ['manage-things-edit-2', 'Change Padel'],
      ['manage-things-disable-2', 'Stop Padel'],
      ['manage-things-enable-3', 'Start Squash'],
    ]) {
      expect(get(c, id).getAttribute('accessibilityrole')).toBe('button');
      expect(get(c, id).getAttribute('accessibilitylabel')).toBe(label);
    }
  });

  it('should disable and enable a row in place', async () => {
    disable.mockResolvedValue({});
    enable.mockResolvedValue({});
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    fireEvent.click(get(c, 'manage-things-disable-2'));
    await waitFor(() => expect(q(c, 'manage-things-enable-2')).not.toBeNull());
    expect(disable).toHaveBeenCalledWith(2);
    fireEvent.click(get(c, 'manage-things-enable-3'));
    await waitFor(() => expect(q(c, 'manage-things-disable-3')).not.toBeNull());
    expect(enable).toHaveBeenCalledWith(3);
  });

  it('should alert and leave the row unchanged when enable fails', async () => {
    enable.mockRejectedValue(new Error('Name taken'));
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Squash')).toBeTruthy());
    fireEvent.click(get(c, 'manage-things-enable-3'));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('Oops', 'Name taken'));
    expect(q(c, 'manage-things-enable-3')).not.toBeNull();
  });

  it('should update the row after a successful rename', async () => {
    rename.mockResolvedValue({ title: 'Tennis' });
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    fireEvent.click(get(c, 'manage-things-edit-2'));
    expect(screen.getByText('Rename Thing')).toBeTruthy();
    expect(screen.getByText('Keep')).toBeTruthy();
    expect(screen.getByText('Drop')).toBeTruthy();
    fireEvent.change(get(c, 'manage-things-rename-input'), { target: { value: 'Tennis' } });
    fireEvent.click(get(c, 'manage-things-rename-save-button'));
    await waitFor(() => expect(screen.getByText('Tennis')).toBeTruthy());
    expect(rename).toHaveBeenCalledWith(2, 'Tennis');
    expect(q(c, 'manage-things-rename-input')).toBeNull();
  });

  it('should keep the modal open with the error when rename is rejected', async () => {
    rename.mockRejectedValue(new Error('Name already exists'));
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    fireEvent.click(get(c, 'manage-things-edit-2'));
    fireEvent.change(get(c, 'manage-things-rename-input'), { target: { value: 'Food' } });
    fireEvent.click(get(c, 'manage-things-rename-save-button'));
    await waitFor(() => expect(get(c, 'manage-things-rename-error').textContent).toBe('Name already exists'));
    expect(q(c, 'manage-things-rename-input')).not.toBeNull();
  });

  it('should ignore a repeat tap while the toggle is still running', async () => {
    let finish: () => void = () => undefined;
    disable.mockReturnValue(new Promise<void>((resolve) => { finish = resolve; }));
    enable.mockResolvedValue({});
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    fireEvent.click(get(c, 'manage-things-disable-2'));
    fireEvent.click(get(c, 'manage-things-disable-2'));
    expect(disable).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    fireEvent.click(get(c, 'manage-things-enable-2'));
    await waitFor(() => expect(q(c, 'manage-things-disable-2')).not.toBeNull());
    expect(enable).toHaveBeenCalledTimes(1);
  });

  it('should refresh silently on refocus, keeping rows without a spinner', async () => {
    renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    let finish: (next: Row[]) => void = () => undefined;
    load.mockReturnValueOnce(new Promise<Row[]>((resolve) => { finish = resolve; }));
    act(() => refocus());
    expect(screen.queryByText('Loading things...')).toBeNull();
    expect(screen.getByText('Padel')).toBeTruthy();
    await act(async () => finish([{ id: 4, title: 'Tennis', isActive: true, mine: true }]));
    expect(screen.getByText('Tennis')).toBeTruthy();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('should keep the rows and show no error screen when a refocus reload fails', async () => {
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    load.mockRejectedValueOnce(new Error('Network error'));
    await act(async () => refocus());
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Padel')).toBeTruthy();
    expect(q(c, 'error-state')).toBeNull();
  });

  it('should show the empty state', async () => {
    load.mockResolvedValue([]);
    const c = renderScreen();
    await waitFor(() => expect(q(c, 'manage-things-empty-state')).not.toBeNull());
    expect(screen.getByText('Nothing here')).toBeTruthy();
  });

  it('should show the error state and reload on retry', async () => {
    load.mockRejectedValueOnce(new Error('Network error'));
    const c = renderScreen();
    await waitFor(() => expect(q(c, 'error-state')).not.toBeNull());
    fireEvent.click(get(c, 'retry-button'));
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
  });
});
