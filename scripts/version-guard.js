#!/usr/bin/env node
// Release version guards for PRs into staging and master (docs/staging-environment.md).
//   node scripts/version-guard.js <base-ref> <base-branch> [head-ref=HEAD]
//   1. A native change needs a MAJOR bump, because runtimeVersion is "<major>.0.0"
//      and an over-the-air update would otherwise reach APKs that cannot run it.
//   2. A PR into master that changes frontend app code needs a higher version.
// The same detection decides whether eas-staging.yml spends an APK build:
//   node scripts/version-guard.js build-needed <before-sha> <head-sha>   (prints native=true|false)
// Limit: this is a heuristic. It does not see every native change.
// Exit 0 = ok, 1 = blocked.
'use strict';

const { execFileSync } = require('node:child_process');
const vm = require('node:vm');

const VERSION_RE = /^(\d+)\.(\d+)\.(\d+)$/;
const NATIVE_PATH_RE = /^frontend\/(android\/|ios\/|plugins\/|google-services\.json$|GoogleService-Info\.plist$)/;
// Images compiled into the staging APK: they do not break updates but only a new APK shows them.
const STAGING_ASSET_RE = /^frontend\/assets\/(icon-staging|adaptive-icon-staging|splash-icon)\.png$/;
const APP_CODE_RE = /^frontend\/(src\/(?!tests\/)|assets\/|App\.tsx$|index\.ts$|app\.config\.js$)/;
const TEST_FILE_RE = /\/__tests__\/|\.test\.tsx?$/;
const NATIVE_NAME_RE = /^(expo($|-)|@expo\/|react($|-native)|@react-native(-[\w-]+)?\/)/;
// Dependencies known to ship no native code. Any other NEW dependency is treated as native.
const JS_ONLY = new Set(['axios', '@react-navigation/native', '@react-navigation/native-stack', 'react-dom', 'react-native-web']);
const PACKAGE_JSON = 'frontend/package.json';

function parseVersion(v) {
  const m = VERSION_RE.exec(String(v ?? '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function compareVersions(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i] ? 1 : -1;
  return 0;
}

// "~54.0.37" -> "54.0": patch releases are assumed compatible.
function minorLine(range) {
  const m = /(\d+)(?:\.(\d+))?/.exec(String(range));
  return m ? `${m[1]}.${m[2] ?? 0}` : String(range);
}

function nativeDependencyChanges(basePkg, headPkg) {
  const base = basePkg?.dependencies ?? {};
  const reasons = [];
  for (const [name, range] of Object.entries(headPkg?.dependencies ?? {})) {
    if (JS_ONLY.has(name)) continue;
    if (!(name in base)) reasons.push(`new dependency ${name}`);
    else if (NATIVE_NAME_RE.test(name) && minorLine(base[name]) !== minorLine(range)) {
      reasons.push(`${name} ${base[name]} -> ${range}`);
    }
  }
  return reasons;
}

// The config minus the keys that change on every release and do not affect the native runtime.
function nativeConfig(expo) {
  const { version, runtimeVersion, extra, android = {}, ios = {}, ...rest } = expo;
  const { versionCode, ...androidRest } = android;
  const { buildNumber, ...iosRest } = ios;
  return { ...rest, android: androidRest, ios: iosRest };
}

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${stable(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

// base / head: { production: expo, staging: expo }.
function nativeConfigChanges(base, head) {
  const keys = new Set();
  for (const variant of Object.keys(head)) {
    const before = nativeConfig(base[variant] ?? {});
    const after = nativeConfig(head[variant]);
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (stable(before[key]) !== stable(after[key])) keys.add(key);
    }
  }
  return [...keys].map((key) => `app config "${key}" changed`);
}

function touchesAppCode(files, basePkg, headPkg) {
  if (files.some((f) => APP_CODE_RE.test(f) && !TEST_FILE_RE.test(f))) return true;
  return files.includes(PACKAGE_JSON) && stable(basePkg?.dependencies) !== stable(headPkg?.dependencies);
}

function evaluate({ baseBranch, files, baseVersion, headVersion, headPackageVersion, nativeReasons, appCodeChanged }) {
  if (!files.some((f) => f.startsWith('frontend/'))) return { ok: true, reason: 'no frontend change' };
  const base = parseVersion(baseVersion);
  const head = parseVersion(headVersion);
  if (!base || !head) {
    return { ok: false, reason: `app version must be MAJOR.MINOR.PATCH (base '${baseVersion}', head '${headVersion}').` };
  }
  if (headPackageVersion !== headVersion) {
    return { ok: false, reason: `${PACKAGE_JSON} version '${headPackageVersion}' must equal the app version ${headVersion}.` };
  }
  if (nativeReasons.length && head[0] <= base[0]) {
    return { ok: false, reason: `native change without a MAJOR version bump (${baseVersion} -> ${headVersion}): ${nativeReasons.join('; ')}.` };
  }
  if (baseBranch === 'master' && appCodeChanged && compareVersions(head, base) <= 0) {
    return { ok: false, reason: `frontend app code changed but version ${headVersion} is not higher than master's ${baseVersion}.` };
  }
  return { ok: true, reason: `${baseVersion} -> ${headVersion}` };
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function show(ref, file) {
  const exists = git(['ls-tree', '--name-only', ref, '--', file]).trim();
  return exists ? git(['show', `${ref}:${file}`]) : null;
}

// Evaluates app.config.js (older refs: app.json) at a ref. Throws, and so blocks, if unreadable.
function readConfigs(ref) {
  const source = show(ref, 'frontend/app.config.js');
  if (source === null) {
    const { expo } = JSON.parse(show(ref, 'frontend/app.json') ?? 'null');
    return { production: expo, staging: expo };
  }
  const module = { exports: {} };
  vm.runInNewContext(source, { module, exports: module.exports });
  const read = (env) => JSON.parse(JSON.stringify(module.exports.buildConfig(env, 0).expo));
  return { production: read({}), staging: read({ APP_VARIANT: 'staging' }) };
}

function changedFiles(from, to) {
  // --no-renames so a moved file is listed at both paths.
  return git(['diff', '--name-only', '--no-renames', from, to]).split('\n').filter(Boolean);
}

const readPackage = (ref) => JSON.parse(show(ref, PACKAGE_JSON));

// Native files, dependencies and app config that differ between two refs, for the given variants.
function nativeReasonsBetween(from, to, files, variants) {
  const pick = (configs) => Object.fromEntries(variants.map((v) => [v, configs[v]]));
  return [
    ...files.filter((f) => NATIVE_PATH_RE.test(f)).map((f) => `${f} changed`),
    ...nativeDependencyChanges(readPackage(from), readPackage(to)),
    ...nativeConfigChanges(pick(readConfigs(from)), pick(readConfigs(to))),
  ];
}

// eas.json settings that shape the staging APK. `env` is left out: OTA carries the JavaScript.
function stagingProfile(ref) {
  const { cli, build } = JSON.parse(show(ref, 'frontend/eas.json') ?? '{}');
  const { env, ...profile } = build?.staging ?? {};
  return { cli, profile };
}

// Why a push to staging needs a new APK; empty means an over-the-air update is enough.
function buildReasons(before, head) {
  const files = changedFiles(before, head);
  if (!files.some((f) => f.startsWith('frontend/'))) return [];
  const major = (ref) => parseVersion(readConfigs(ref).staging.version)?.[0];
  return [
    ...nativeReasonsBetween(before, head, files, ['staging']),
    ...(major(before) === major(head) ? [] : ['MAJOR version changed (new runtimeVersion)']),
    ...files.filter((f) => STAGING_ASSET_RE.test(f)).map((f) => `${f} changed`),
    ...(stable(stagingProfile(before)) === stable(stagingProfile(head)) ? [] : ['eas.json staging build settings changed']),
  ];
}

function check(baseRef, baseBranch, headRef) {
  const mergeBase = git(['merge-base', baseRef, headRef]).trim();
  const files = changedFiles(mergeBase, headRef);
  if (!files.some((f) => f.startsWith('frontend/'))) return { ok: true, reason: 'no frontend change' };
  const basePkg = readPackage(mergeBase);
  const headPkg = readPackage(headRef);
  const nativeReasons = nativeReasonsBetween(mergeBase, headRef, files, ['production', 'staging']);
  return evaluate({
    baseBranch,
    files,
    // Versions compare with the base branch's tip, native content with the merge base.
    baseVersion: readConfigs(baseRef).production.version,
    headVersion: readConfigs(headRef).production.version,
    headPackageVersion: headPkg.version,
    nativeReasons,
    appCodeChanged: touchesAppCode(files, basePkg, headPkg),
  });
}

function main([baseRef, baseBranch, headRef = 'HEAD']) {
  if (baseRef === 'build-needed' && baseBranch) {
    const reasons = buildReasons(baseBranch, headRef);
    console.error(`[version-guard] ${reasons.length ? `APK build: ${reasons.join('; ')}` : 'OTA only, no APK build'}`);
    console.log(`native=${reasons.length > 0}`);
    return 0;
  }
  if (!baseRef || !baseBranch) {
    console.error('usage: version-guard.js <base-ref> <base-branch> [head-ref]');
    return 1;
  }
  const result = check(baseRef, baseBranch, headRef);
  console.log(`[version-guard] ${result.ok ? 'OK' : 'BLOCKED'}: ${result.reason}`);
  return result.ok ? 0 : 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));

module.exports = {
  parseVersion, compareVersions, nativeDependencyChanges, nativeConfigChanges,
  touchesAppCode, evaluate, check, buildReasons,
};
