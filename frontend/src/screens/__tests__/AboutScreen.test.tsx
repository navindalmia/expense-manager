import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import type { AboutInfo } from '../../utils/aboutInfo';

const mockInfo: { value: AboutInfo } = { value: {} as AboutInfo };
vi.mock('../../utils/aboutInfo', () => ({ getAboutInfo: () => mockInfo.value }));

vi.mock('../../services/releaseNotesService', () => ({
  fetchReleaseNotes: vi.fn().mockResolvedValue({ releases: [], fromCache: false, error: null }),
}));

import AboutScreen from '../AboutScreen';

const base: AboutInfo = {
  appName: 'expense-manager', version: '1.0.0', buildNumber: null, environment: 'production',
  release: null, updateId: null, updateCreatedAt: null, isEmbedded: true,
};
const text = (c: HTMLElement, id: string): string | null =>
  c.querySelector(`[testid="${id}"]`)?.textContent ?? null;

describe('AboutScreen', () => {
  it('should render production version, environment and embedded build', () => {
    mockInfo.value = base;
    const { container } = render(<AboutScreen />);
    expect(text(container, 'about-version')).toBe('Version 1.0.0');
    expect(text(container, 'about-environment')).toBe('Environment: Production');
    expect(text(container, 'about-update')).toBe('Embedded build');
    expect(text(container, 'about-backend')).toBeNull();
    expect(text(container, 'about-build')).toBeNull();
  });

  it('should render staging with build number', () => {
    mockInfo.value = { ...base, environment: 'staging', buildNumber: '77' };
    const { container } = render(<AboutScreen />);
    expect(text(container, 'about-environment')).toBe('Environment: Staging');
    expect(text(container, 'about-build')).toBe('77');
  });

  it('should show the baked-in release date and commit in production and staging', () => {
    for (const environment of ['production', 'staging'] as const) {
      mockInfo.value = { ...base, environment, release: { date: '2026-12-31', commit: '0123456' } };
      const { container, unmount } = render(<AboutScreen />);
      expect(text(container, 'about-release')).toBe('2026-12-31 (0123456)');
      unmount();
    }
  });

  it('should fall back to Local build without release info', () => {
    mockInfo.value = base;
    expect(text(render(<AboutScreen />).container, 'about-release')).toBe('Local build');
  });

  it('should render OTA update id and date', () => {
    mockInfo.value = { ...base, isEmbedded: false, updateId: 'abcdef1', updateCreatedAt: '2026-10-01' };
    const { container } = render(<AboutScreen />);
    expect(text(container, 'about-update')).toBe('abcdef1 (2026-10-01)');
  });

  it('should render inside a safe-area view so content clears the system nav bar', () => {
    mockInfo.value = base;
    const { container } = render(<AboutScreen />);
    expect(container.querySelector('[data-rn-safe-area-view="true"] [testid="about-screen"]')).not.toBeNull();
  });

  it('should show the device diagnostics card on staging only', () => {
    mockInfo.value = { ...base, environment: 'staging' };
    const staging = render(<AboutScreen />).container;
    expect(staging.querySelector('[testid="device-diagnostics"]')).not.toBeNull();
    expect(staging.querySelector('[testid="update-check-button"]')).not.toBeNull();
    mockInfo.value = base;
    const production = render(<AboutScreen />).container;
    expect(production.querySelector('[testid="device-diagnostics"]')).toBeNull();
    expect(production.querySelector('[testid="update-check-button"]')).toBeNull();
  });

  it('should show the What\'s new section on staging only', () => {
    mockInfo.value = { ...base, environment: 'staging' };
    expect(render(<AboutScreen />).container.querySelector('[testid="whats-new-section"]')).not.toBeNull();
    mockInfo.value = base;
    expect(render(<AboutScreen />).container.querySelector('[testid="whats-new-section"]')).toBeNull();
  });

  it('should render the What\'s new section last, after the diagnostics card', () => {
    mockInfo.value = { ...base, environment: 'staging' };
    const { container } = render(<AboutScreen />);
    const diag = container.querySelector('[testid="device-diagnostics"]') as Node;
    const whatsNew = container.querySelector('[testid="whats-new-section"]') as Node;
    expect(diag.compareDocumentPosition(whatsNew) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(whatsNew.parentElement?.lastElementChild).toBe(whatsNew);
  });
});
