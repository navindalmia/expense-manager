// Dynamic Expo config. Replaces the static app.json (same content, same keys).
//
// APP_VARIANT selects the build flavour:
//   (unset / "production") -> identical to the former app.json
//   "staging"              -> separate Android app id, scheme and name so the
//                             staging app installs beside the live one and
//                             deep links never open the wrong app.
// The EAS projectId, slug and owner stay shared: staging is a second
// application id inside the same Expo project.
//
// IMPORTANT: the production output is pinned by a fixture
// (src/__tests__/config/app.production.fixture.json). If you intentionally
// change the production config below, update that fixture in the same commit.
//
// versionCode: eas.json `autoIncrement` cannot write to a dynamic config with
// appVersionSource "local", so both variants derive a monotonically increasing
// versionCode (minutes since epoch) so each APK installs over the last.
// STAGING_VERSION_CODE / PRODUCTION_VERSION_CODE override it.
//
// runtimeVersion is "<major>.0.0": over-the-air updates reach every install of
// the same major. Bump the major for any native change (docs/staging-environment.md).
'use strict';

const baseConfig = {
  "name": "expense-manager",
  "slug": "expense-manager",
  "version": "1.1.0",
  "orientation": "portrait",
  "icon": "./assets/icon.png",
  "userInterfaceStyle": "light",
  "newArchEnabled": true,
  "splash": {
    "image": "./assets/splash-icon.png",
    "resizeMode": "contain",
    "backgroundColor": "#ffffff"
  },
  "ios": {
    "bundleIdentifier": "com.navindalmia.expensemanager",
    "supportsTablet": true
  },
  "android": {
    "package": "com.navindalmia.expensemanager",
    "adaptiveIcon": {
      "foregroundImage": "./assets/adaptive-icon.png",
      "backgroundColor": "#ffffff"
    },
    "edgeToEdgeEnabled": true,
    "predictiveBackGestureEnabled": false
  },
  "web": {
    "favicon": "./assets/favicon.png"
  },
  "extra": {
    "eas": {
      "projectId": "63b2fcf6-3023-4438-ae0c-1cae0a79d675"
    }
  },
  "owner": "navindalmia",
  "updates": {
    "url": "https://u.expo.dev/63b2fcf6-3023-4438-ae0c-1cae0a79d675"
  }
};

const STAGING_OVERRIDES = {
  name: 'Expense Manager (Staging)',
  scheme: 'expensemanagerstaging',
  androidPackage: 'com.navindalmia.expensemanager.staging',
};

function runtimeVersionFor(version) {
  return `${version.split('.')[0]}.0.0`;
}

function versionCodeFor(rawOverride, now) {
  const override = Number(rawOverride);
  return Number.isInteger(override) && override > 0 ? override : Math.floor(now / 60000);
}

// Date and short commit shown on the About screen. RELEASE_* come from the shared
// publish workflow; EAS_BUILD_GIT_COMMIT_HASH is set on EAS builders. Absent locally.
function releaseInfo(env, now) {
  const commit = env.RELEASE_COMMIT || env.EAS_BUILD_GIT_COMMIT_HASH || '';
  if (!/^[0-9a-f]{7,40}$/i.test(commit)) return null;
  return { commit: commit.slice(0, 7), date: env.RELEASE_DATE || new Date(now).toISOString().slice(0, 10) };
}

function buildConfig(env = process.env, now = Date.now()) {
  const release = releaseInfo(env, now);
  const common = {
    ...baseConfig,
    runtimeVersion: runtimeVersionFor(baseConfig.version),
    extra: release ? { ...baseConfig.extra, release } : baseConfig.extra,
  };
  if (env.APP_VARIANT !== 'staging') {
    return {
      expo: {
        ...common,
        android: { ...common.android, versionCode: versionCodeFor(env.PRODUCTION_VERSION_CODE, now) },
      },
    };
  }
  return {
    expo: {
      ...common,
      name: STAGING_OVERRIDES.name,
      scheme: STAGING_OVERRIDES.scheme,
      icon: './assets/icon-staging.png',
      extra: { ...common.extra, appVariant: 'staging' },
      // Staging testers install by link and want a new OTA update on the SAME launch: wait up to
      // 5s for it at startup instead of the default (apply on the launch after next). Staging only;
      // production keeps the default so a slow network never delays the live app's start.
      updates: { ...baseConfig.updates, checkAutomatically: 'ON_LOAD', fallbackToCacheTimeout: 5000 },
      web: { ...baseConfig.web, favicon: './assets/favicon-staging.png' },
      android: {
        ...baseConfig.android,
        adaptiveIcon: {
          foregroundImage: './assets/adaptive-icon-staging.png',
          backgroundColor: '#F57C00',
        },
        package: STAGING_OVERRIDES.androidPackage,
        versionCode: versionCodeFor(env.STAGING_VERSION_CODE, now),
      },
    },
  };
}

// Expo calls the exported function with { config }; we ignore it and return the full config.
module.exports = () => buildConfig(process.env);
module.exports.buildConfig = buildConfig;
module.exports.runtimeVersionFor = runtimeVersionFor;
