import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);
const { buildConfig, runtimeVersionFor } = require('../../../app.config.js') as {
  runtimeVersionFor: (version: string) => string;
  buildConfig: (env: Record<string, string | undefined>, now?: number) => { expo: Record<string, any> };
};

// The fixture's versionCode is the one derived from this instant.
const FIXED_NOW = 29800000 * 60000;

const productionFixture = JSON.parse(
  fs.readFileSync(path.join(__dirname, 'app.production.fixture.json'), 'utf8'),
) as { expo: Record<string, unknown> };

describe('app.config.js', () => {
  it('should resolve to the former app.json when APP_VARIANT is unset', () => {
    expect(buildConfig({}, FIXED_NOW)).toEqual(productionFixture);
  });

  it('should resolve to the former app.json when APP_VARIANT is production', () => {
    expect(buildConfig({ APP_VARIANT: 'production' }, FIXED_NOW)).toEqual(productionFixture);
  });

  it('should use a separate package, scheme and name for the staging variant', () => {
    const { expo } = buildConfig({ APP_VARIANT: 'staging' });
    expect(expo.android.package).toBe('com.navindalmia.expensemanager.staging');
    expect(expo.scheme).toBe('expensemanagerstaging');
    expect(expo.name).toBe('Expense Manager (Staging)');
  });

  it('should keep the shared EAS project, slug and owner in the staging variant', () => {
    const { expo } = buildConfig({ APP_VARIANT: 'staging' });
    expect(expo.slug).toBe('expense-manager');
    expect(expo.owner).toBe('navindalmia');
    expect(expo.extra.eas.projectId).toBe(productionFixture.expo.extra && (productionFixture.expo.extra as any).eas.projectId);
  });

  it('should leave production android package untouched', () => {
    expect(buildConfig({}).expo.android.package).toBe('com.navindalmia.expensemanager');
  });
});

describe('staging versionCode', () => {
  it('should increase with time so successive staging APKs install over each other', () => {
    const a = buildConfig({ APP_VARIANT: 'staging' }, 60000 * 1000).expo.android.versionCode;
    const b = buildConfig({ APP_VARIANT: 'staging' }, 60000 * 1001).expo.android.versionCode;
    expect(b).toBeGreaterThan(a);
  });

  it('should honour STAGING_VERSION_CODE and keep it out of production', () => {
    expect(buildConfig({ APP_VARIANT: 'staging', STAGING_VERSION_CODE: '42' }).expo.android.versionCode).toBe(42);
    expect(buildConfig({ STAGING_VERSION_CODE: '42' }, FIXED_NOW).expo.android.versionCode).toBe(29800000);
  });

  it('should derive an increasing production versionCode above the installed 1', () => {
    const a = buildConfig({}, FIXED_NOW).expo.android.versionCode;
    expect(a).toBeGreaterThan(1);
    expect(buildConfig({}, FIXED_NOW + 60000).expo.android.versionCode).toBe(a + 1);
    expect(buildConfig({ PRODUCTION_VERSION_CODE: '7' }).expo.android.versionCode).toBe(7);
  });
});

describe('eas.json profiles', () => {
  const eas = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../eas.json'), 'utf8'));
  const PROD_URL = 'https://expense-manager-udoo.onrender.com/api';

  it('should never point the staging profile at the production API', () => {
    const url = eas.build.staging.env.EXPO_PUBLIC_API_BASE_URL as string;
    expect(url).not.toBe(PROD_URL);
    expect(url).not.toContain('expense-manager-udoo');
  });

  it('should build the staging profile as an APK on the staging channel with APP_VARIANT=staging', () => {
    expect(eas.build.staging.channel).toBe('staging');
    expect(eas.build.staging.android.buildType).toBe('apk');
    expect(eas.build.staging.env.APP_VARIANT).toBe('staging');
  });

  it('should leave the preview profile pointing at production', () => {
    expect(eas.build.preview.env.EXPO_PUBLIC_API_BASE_URL).toBe(PROD_URL);
    expect(eas.build.preview.channel).toBe('preview');
    expect(eas.build.preview.env.APP_VARIANT).toBeUndefined();
  });

  describe('staging icons', () => {
    const assets = path.join(__dirname, '..', '..', '..', 'assets');
    const png = (f: string): Buffer => fs.readFileSync(path.join(assets, f));

    it('should point the staging variant at the staging icon files', () => {
      const { expo } = buildConfig({ APP_VARIANT: 'staging' });
      expect(expo.icon).toBe('./assets/icon-staging.png');
      expect(expo.web.favicon).toBe('./assets/favicon-staging.png');
      expect(expo.android.adaptiveIcon.foregroundImage).toBe('./assets/adaptive-icon-staging.png');
      expect(expo.android.adaptiveIcon.backgroundColor).toBe('#F57C00');
    });

    it('should keep the production icons unchanged', () => {
      const { expo } = buildConfig({});
      expect(expo.icon).toBe('./assets/icon.png');
      expect(expo.android.adaptiveIcon.backgroundColor).toBe('#ffffff');
    });

    it.each([
      ['icon-staging.png', 1024],
      ['adaptive-icon-staging.png', 1024],
      ['favicon-staging.png', 48],
    ])('should ship %s as a %i px PNG', (file, size) => {
      const b = png(file);
      expect(b.subarray(1, 4).toString()).toBe('PNG');
      expect(b.readUInt32BE(16)).toBe(size);
      expect(b.readUInt32BE(20)).toBe(size);
    });
  });
});

describe('appVariant exposure', () => {
  it('should set extra.appVariant to staging only for the staging variant', () => {
    expect(buildConfig({ APP_VARIANT: 'staging' }).expo.extra.appVariant).toBe('staging');
    expect(buildConfig({}).expo.extra.appVariant).toBeUndefined();
    expect(buildConfig({ APP_VARIANT: 'staging' }).expo.extra.eas).toBeDefined();
  });
});

describe('staging OTA update behaviour', () => {
  it('should wait up to 5s for an update at launch in the staging variant only', () => {
    const staging = buildConfig({ APP_VARIANT: 'staging' }).expo.updates;
    expect(staging.checkAutomatically).toBe('ON_LOAD');
    expect(staging.fallbackToCacheTimeout).toBe(5000);
    expect(staging.url).toBe(buildConfig({}).expo.updates.url);
    expect(buildConfig({}).expo.updates.fallbackToCacheTimeout).toBeUndefined();
  });
});

describe('runtimeVersion', () => {
  it.each([[{}], [{ APP_VARIANT: 'staging' }]])('should be 2.0.0 so SDK 54 binaries (1.0.0) never receive SDK 58 updates (%j)', (env) => {
    const { expo } = buildConfig(env);
    expect(expo.version).toBe('2.0.0');
    expect(expo.runtimeVersion).toBe('2.0.0');
  });

  it('should follow the major only', () => {
    expect(runtimeVersionFor('1.9.3')).toBe('1.0.0');
    expect(runtimeVersionFor('2.4.1')).toBe('2.0.0');
    expect(runtimeVersionFor('10.0.0')).toBe('10.0.0');
  });

  it('should keep package.json on the same version', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../../../package.json'), 'utf8')) as { version: string };
    expect(pkg.version).toBe(buildConfig({}).expo.version);
  });
});

describe('release label', () => {
  const COMMIT = '0123456789abcdef0123456789abcdef01234567';

  it('should bake the short commit and the given date into extra.release', () => {
    for (const variant of [undefined, 'staging']) {
      const { expo } = buildConfig({ APP_VARIANT: variant, RELEASE_COMMIT: COMMIT, RELEASE_DATE: '2026-12-31' });
      expect(expo.extra.release).toEqual({ commit: '0123456', date: '2026-12-31' });
      expect(expo.extra.eas).toBeDefined();
    }
  });

  it('should use the EAS builder commit and the build date', () => {
    const { expo } = buildConfig({ EAS_BUILD_GIT_COMMIT_HASH: COMMIT }, Date.UTC(2027, 0, 2));
    expect(expo.extra.release).toEqual({ commit: '0123456', date: '2027-01-02' });
  });

  it('should omit the label without a usable commit', () => {
    expect(buildConfig({}).expo.extra.release).toBeUndefined();
    expect(buildConfig({ RELEASE_COMMIT: 'not-a-sha' }).expo.extra.release).toBeUndefined();
  });
});
