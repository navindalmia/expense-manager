import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { Alert, Linking } from 'react-native';
import { useWhatsAppShare } from '../../hooks/useWhatsAppShare';
import type { Group } from '../../services/groupService';

const group = { id: 1, name: 'Flat' } as Group;

const share = (lastActionAt: number): (() => Promise<void>) =>
  renderHook(() => useWhatsAppShare({ group, loading: false, lastActionFinishedAtRef: { current: lastActionAt } })).result.current;

describe('useWhatsAppShare', () => {
  beforeEach(() => {
    vi.mocked(Linking.openURL).mockReset();
    vi.mocked(Alert.alert).mockReset();
  });

  it('should fall back to wa.me and alert when both links fail', async () => {
    vi.mocked(Linking.openURL).mockRejectedValue(new Error('no app'));
    await share(0)();
    expect(vi.mocked(Linking.openURL).mock.calls.map((c) => c[0].split('?')[0]))
      .toEqual(['whatsapp://send', 'https://wa.me/']);
    expect(Alert.alert).toHaveBeenCalledWith('Could not open WhatsApp', expect.any(String));
  });

  it('should ignore a press right after another action finished', async () => {
    await share(Date.now())();
    expect(Linking.openURL).not.toHaveBeenCalled();
  });
});
