/**
 * About / build info helper.
 *
 * Collects non-secret facts about the running build (version, environment,
 * JS update id, backend host) for the About screen. Every native-module read is
 * wrapped in try/catch so jest/vitest and web never crash.
 */
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { isStaging } from './appVariant';

type AppEnvironment = 'production' | 'staging';

export interface AboutInfo {
  appName: string;
  version: string;
  buildNumber: string | null;
  environment: AppEnvironment;
  /** Date and short commit baked in at export/build time; null in local runs. */
  release: { date: string; commit: string } | null;
  updateId: string | null;
  updateCreatedAt: string | null;
  isEmbedded: boolean;
}

function resolveEnvironment(): AppEnvironment {
  try {
    return isStaging() ? 'staging' : 'production';
  } catch {
    return 'production';
  }
}

// expoConfig comes from the running bundle: after an over-the-air update its versionCode
// is the publish machine's, not the installed APK's, so it is only shown for the embedded bundle.
function resolveBuildNumber(isEmbedded: boolean): string | null {
  try {
    const native = Constants.nativeBuildVersion;
    if (native) return String(native);
    if (!isEmbedded) return null;
    const code = Constants.expoConfig?.android?.versionCode;
    return code ? String(code) : null;
  } catch {
    return null;
  }
}

function resolveRelease(): AboutInfo['release'] {
  const release: unknown = Constants.expoConfig?.extra?.release;
  if (typeof release !== 'object' || release === null) return null;
  const { date, commit } = release as { date?: unknown; commit?: unknown };
  return typeof date === 'string' && typeof commit === 'string' ? { date, commit } : null;
}

function resolveUpdate(): Pick<AboutInfo, 'updateId' | 'updateCreatedAt' | 'isEmbedded'> {
  try {
    const embedded = Updates.isEmbeddedLaunch !== false;
    const id = Updates.updateId ? String(Updates.updateId).slice(0, 7) : null;
    const created = Updates.createdAt ? new Date(Updates.createdAt).toISOString().slice(0, 10) : null;
    if (embedded || !id) return { updateId: null, updateCreatedAt: null, isEmbedded: true };
    return { updateId: id, updateCreatedAt: created, isEmbedded: false };
  } catch {
    return { updateId: null, updateCreatedAt: null, isEmbedded: true };
  }
}

export function getAboutInfo(): AboutInfo {
  const update = resolveUpdate();
  return {
    appName: Constants.expoConfig?.name ?? 'Expense Manager',
    version: Constants.expoConfig?.version ?? 'unknown',
    buildNumber: resolveBuildNumber(update.isEmbedded),
    release: resolveRelease(),
    environment: resolveEnvironment(),
    ...update,
  };
}
