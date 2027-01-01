/**
 * Regression: the production OTA was exported by `eas update` without EXPO_PUBLIC_API_BASE_URL
 * (eas update ignores eas.json build.env), so the published app threw at startup.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(__dirname, '../../../..');
const read = (file: string): string => fs.readFileSync(path.join(root, file), 'utf8');
const workflowDir = '.github/workflows';

// Every workflow step (split on "- " list items) that runs `eas update`, comments removed.
const publishSteps = (): string[] =>
  fs
    .readdirSync(path.join(root, workflowDir))
    .flatMap((name) =>
      read(`${workflowDir}/${name}`)
        .replace(/^\s*#.*$/gm, '')
        .split(/^(?=\s*- )/m),
    )
    .filter((step) => /\beas update\s+--/.test(step));

describe('issue #257: OTA publishes always carry the API URL', () => {
  it('should publish only an already exported and verified bundle', () => {
    const steps = publishSteps();
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) {
      expect(step).toContain('--skip-bundler --input-dir dist');
      // `if: always()` or continue-on-error would publish even when the bundle check failed.
      expect(step).not.toMatch(/\bif:|continue-on-error/);
    }
  });

  it('should export with the URL and a clear cache, then verify, then publish', () => {
    const shared = read(`${workflowDir}/eas-publish.yml`);
    const exportAt = shared.indexOf('npx expo export');
    const verifyAt = shared.indexOf('eas-bundle-check.js verify frontend/dist');
    const publishAt = shared.indexOf('eas update --branch');
    expect(exportAt).toBeGreaterThan(-1);
    expect(verifyAt).toBeGreaterThan(exportAt);
    expect(publishAt).toBeGreaterThan(verifyAt);
    const exportStep = shared.slice(shared.lastIndexOf('- name:', exportAt), verifyAt);
    expect(exportStep).toContain('--clear');
    expect(exportStep).toContain('EXPO_PUBLIC_API_BASE_URL: ${{ steps.api.outputs.url }}');
  });

  it('should run the bundle check unconditionally, against the URL that was exported', () => {
    const verifySteps = read(`${workflowDir}/eas-publish.yml`)
      .replace(/^\s*#.*$/gm, '')
      .split(/^(?=\s*- )/m)
      .filter((step) => step.includes('eas-bundle-check.js verify'));
    expect(verifySteps).toHaveLength(1);
    const [step] = verifySteps;
    expect(step).not.toMatch(/\bif:|continue-on-error|\|\|/);
    expect(step).toContain('API_URL: ${{ steps.api.outputs.url }}');
    expect(step).toMatch(/^\s*run: node scripts\/eas-bundle-check\.js verify frontend\/dist "\$API_URL"$/m);
  });

  it('should take the production URL from eas.json build.preview.env only', () => {
    const production = read(`${workflowDir}/eas-build.yml`);
    expect(production).toContain('uses: ./.github/workflows/eas-publish.yml');
    expect(production).toContain('api-url-from-profile: preview');
    expect(production).not.toContain('onrender.com');
    const eas: { build: { preview: { env: { EXPO_PUBLIC_API_BASE_URL: string } } } } = JSON.parse(
      read('frontend/eas.json'),
    );
    expect(eas.build.preview.env.EXPO_PUBLIC_API_BASE_URL).toMatch(/^https:\/\/.+\/api$/);
  });
});
