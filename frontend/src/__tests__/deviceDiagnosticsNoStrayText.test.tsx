import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import DeviceDiagnostics from '../components/DeviceDiagnostics';

vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 1, bottom: 2 }) }));

describe('DeviceDiagnostics', () => {
  it('should not put a bare text node directly inside the card View (crashes React Native)', () => {
    const { container } = render(<DeviceDiagnostics />);
    const card = container.querySelector('[testid="device-diagnostics"]');
    expect(card).not.toBeNull();
    const bare = Array.from(card?.childNodes ?? []).filter((n) => n.nodeType === Node.TEXT_NODE);
    expect(bare.map((n) => n.textContent)).toEqual([]);
  });
});
