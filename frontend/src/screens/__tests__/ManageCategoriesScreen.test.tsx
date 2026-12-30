/**
 * ManageCategoriesScreen (U7): wiring of the category service and EN/FR strings.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import type { CategoryUsage } from '../../services/categoryService';
import type { ManageCategoriesScreenProps } from '../../types/navigation';

const api = {
  getCategoryUsage: vi.fn(),
  renameCategory: vi.fn(),
  disableCategory: vi.fn(),
  enableCategory: vi.fn(),
};
vi.mock('../../services/categoryService', () => ({
  getCategoryUsage: (...a: unknown[]) => api.getCategoryUsage(...a),
  renameCategory: (...a: unknown[]) => api.renameCategory(...a),
  disableCategory: (...a: unknown[]) => api.disableCategory(...a),
  enableCategory: (...a: unknown[]) => api.enableCategory(...a),
}));
vi.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
}));
let french = false;
vi.mock('../../i18n/resolveLocale', () => ({ isFrenchLocale: () => french }));

import ManageCategoriesScreen from '../ManageCategoriesScreen';

const rows: CategoryUsage[] = [
  { id: 1, code: 'FOOD', label: 'Food', isActive: true, isBuiltIn: true, isOwn: false, groupCount: 2, expenseCount: 5 },
  { id: 9, code: 'CUSTOM_PADEL', label: 'Padel', isActive: true, isBuiltIn: false, isOwn: true, groupCount: 1, expenseCount: 0 },
];

const q = (c: HTMLElement, id: string): HTMLElement | null => c.querySelector(`[testid="${id}"]`);
const renderScreen = (): HTMLElement =>
  render(<ManageCategoriesScreen {...({} as unknown as ManageCategoriesScreenProps)} />).container;

describe('ManageCategoriesScreen', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    french = false;
    api.getCategoryUsage.mockResolvedValue(rows);
  });

  it('should list built-ins without actions and own categories with them', async () => {
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    expect(api.getCategoryUsage).toHaveBeenCalledWith({ includeDisabled: true });
    expect(screen.getByText('2 groups, 5 expenses')).toBeTruthy();
    expect(screen.getByText('1 group, 0 expenses')).toBeTruthy();
    expect(q(c, 'manage-categories-edit-1')).toBeNull();
    expect(q(c, 'manage-categories-edit-9')).not.toBeNull();
    expect(q(c, 'manage-categories-disable-9')).not.toBeNull();
  });

  it('should rename and disable through the category service', async () => {
    api.renameCategory.mockResolvedValue({ ...rows[1], label: 'Tennis' });
    api.disableCategory.mockResolvedValue({});
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    fireEvent.click(q(c, 'manage-categories-edit-9') as HTMLElement);
    expect(screen.getByText('Rename Category')).toBeTruthy();
    fireEvent.change(q(c, 'manage-categories-rename-input') as HTMLElement, { target: { value: 'Tennis' } });
    fireEvent.click(q(c, 'manage-categories-rename-save-button') as HTMLElement);
    await waitFor(() => expect(screen.getByText('Tennis')).toBeTruthy());
    expect(api.renameCategory).toHaveBeenCalledWith(9, 'Tennis');
    fireEvent.click(q(c, 'manage-categories-disable-9') as HTMLElement);
    await waitFor(() => expect(q(c, 'manage-categories-enable-9')).not.toBeNull());
    expect(api.disableCategory).toHaveBeenCalledWith(9);
  });

  it('should render French strings on a French device', async () => {
    french = true;
    const c = renderScreen();
    expect(screen.getByText('Chargement des catégories...')).toBeTruthy();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());
    expect(screen.getByText('2 groupes, 5 dépenses')).toBeTruthy();
    expect(screen.getByText('1 groupe, 0 dépense')).toBeTruthy();
    expect(screen.getByText('Modifier')).toBeTruthy();
    expect(screen.getByText('Désactiver')).toBeTruthy();
    fireEvent.click(q(c, 'manage-categories-edit-9') as HTMLElement);
    expect(screen.getByText('Renommer la catégorie')).toBeTruthy();
    expect(screen.getByText('Enregistrer')).toBeTruthy();
    expect(screen.getByText('Annuler')).toBeTruthy();
  });

  it.each([
    ['disable', true],
    ['enable', false],
  ] as const)('should allow tapping a row again after %s fails', async (action, isActive) => {
    const toggle = action === 'disable' ? api.disableCategory : api.enableCategory;
    toggle.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({});
    api.getCategoryUsage.mockResolvedValue([{ ...rows[1], isActive }]);
    const c = renderScreen();
    await waitFor(() => expect(screen.getByText('Padel')).toBeTruthy());

    await act(async () => {
      fireEvent.click(q(c, `manage-categories-${action}-9`) as HTMLElement);
    });
    await act(async () => {
      fireEvent.click(q(c, `manage-categories-${action}-9`) as HTMLElement);
    });

    expect(toggle).toHaveBeenCalledTimes(2);
  });
});
