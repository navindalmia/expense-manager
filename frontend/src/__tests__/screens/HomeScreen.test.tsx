/** Characterization of Home: states, header, group card, edit/delete wiring and expired-session logout. */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, cleanup, waitFor, fireEvent, act } from '@testing-library/react';

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface ModalProps {
  visible: boolean;
  group: { id: number } | null;
  currentUserId?: number;
  onDeleted: (id: number) => void;
}
const { mockGet, logout, modal } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  logout: vi.fn(async () => {}),
  modal: { current: null as unknown },
}));
const auth = vi.hoisted(() => ({ value: null as unknown }));
// The shared mock's FlatList ignores ListEmptyComponent, so this file supplies one that renders it.
type Props = Record<string, unknown> & { children?: React.ReactNode };
vi.mock('react-native', () => ({
  View: ({ children, ...p }: Props) => <div {...p}>{children}</div>,
  Text: ({ children, ...p }: Props) => <span {...p}>{children}</span>,
  TouchableOpacity: ({ children, onPress, ...p }: Props & { onPress?: () => void }) => (
    <button {...p} onClick={onPress}>{children}</button>
  ),
  FlatList: (p: { data: unknown[]; renderItem: (a: { item: unknown }) => React.ReactNode; ListEmptyComponent: React.ComponentType }) => (
    <div>
      {p.data.length === 0 ? <p.ListEmptyComponent /> : p.data.map((item, i) => <div key={i}>{p.renderItem({ item })}</div>)}
    </div>
  ),
  RefreshControl: () => null,
  ActivityIndicator: () => null,
  StyleSheet: { create: <T,>(s: T): T => s },
  Platform: { OS: 'ios' },
}));
vi.mock('../../api/http', () => ({ http: { get: mockGet } }));
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth.value }));
vi.mock('@react-navigation/native', () => ({ useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]) }));
vi.mock('../../components/StagingBanner', () => ({ default: () => null }));
vi.mock('../../components/HomeMenu', () => ({ default: () => null }));
vi.mock('../../components/EditGroupModal', () => ({
  default: (props: unknown) => {
    modal.current = props;
    return null;
  },
}));
vi.mock('../../utils/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn(), debug: vi.fn() } }));

import HomeScreen from '../../screens/HomeScreen';

const group = {
  id: 3,
  name: 'Trip',
  description: 'Beach',
  currency: { id: 1, code: 'EUR', label: 'Euro' },
  totalAmount: 10,
  userPersonalTotal: 5,
  _count: { expenses: 4, members: 2 },
  createdAt: '2026-03-15T12:00:00Z',
};
const navigation = { navigate: vi.fn(), setOptions: vi.fn() };
const renderScreen = (): HTMLElement =>
  render(<HomeScreen {...({ navigation } as unknown as React.ComponentProps<typeof HomeScreen>)} />).container;
const byId = (c: HTMLElement, id: string): Promise<HTMLElement> =>
  waitFor(() => {
    const el = c.querySelector(`[testid="${id}"], [data-testid="${id}"]`);
    if (!el) throw new Error(`missing ${id}`);
    return el as HTMLElement;
  });
const modalProps = (): ModalProps => modal.current as ModalProps;

describe('HomeScreen', () => {
  beforeEach(() => {
    cleanup();
    mockGet.mockReset();
    logout.mockClear();
    navigation.navigate.mockClear();
    auth.value = { logout, user: { id: 9 } };
    mockGet.mockResolvedValue({ data: { data: [group] } });
  });

  it('should render the header and group card and navigate from them', async () => {
    const c = renderScreen();
    const card = await byId(c, 'group-card-3');
    expect(card.textContent).toBe('Trip4 expenses • 2 membersEURBeachMarch 202610.00 EURYour share: 5.00');
    expect(c.textContent).toContain('ExpenseShareTrack personal expenses or split Group ones!+ NewExpense Groups');
    fireEvent.click(card);
    fireEvent.click(await byId(c, 'add-group-button'));
    expect(navigation.navigate.mock.calls).toEqual([
      ['ExpenseList', { groupId: 3, groupName: 'Trip', groupCurrencyCode: 'EUR' }],
      ['CreateGroup'],
    ]);
  });

  it('should open the edit modal for the group and drop it from the list on delete', async () => {
    const c = renderScreen();
    fireEvent.click(await byId(c, 'edit-group-button-3'));
    expect(modalProps().visible).toBe(true);
    expect(modalProps().group?.id).toBe(3);
    expect(modalProps().currentUserId).toBe(9);
    await act(async () => modalProps().onDeleted(3));
    expect(modalProps().visible).toBe(false);
    expect(modalProps().group).toBeNull();
    await byId(c, 'empty-state');
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  it('should show the empty state with a create button', async () => {
    mockGet.mockResolvedValue({ data: { data: [] } });
    const c = renderScreen();
    expect((await byId(c, 'empty-state')).textContent).toBe(
      '📋No expense groups yetCreate a new group to start tracking expenses+ Create Group',
    );
    fireEvent.click(await byId(c, 'create-group-button'));
    expect(navigation.navigate).toHaveBeenCalledWith('CreateGroup');
  });

  it('should log out on an expired session', async () => {
    mockGet.mockRejectedValue({ status: 401 });
    renderScreen();
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });

  it('should show the error screen when the first load fails', async () => {
    mockGet.mockRejectedValue(new Error('boom'));
    const c = renderScreen();
    await waitFor(() => expect(c.textContent).toContain('boom'));
    expect(logout).not.toHaveBeenCalled();
  });
});
