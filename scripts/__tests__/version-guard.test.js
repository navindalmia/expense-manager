'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const guard = require('../version-guard');

const SCRIPT = path.join(__dirname, '..', 'version-guard.js');
const APP_CONFIG = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'app.config.js'), 'utf8');
const PKG = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'package.json'), 'utf8'));

const input = (over) => ({
  baseBranch: 'staging', files: ['frontend/src/a.ts'], baseVersion: '1.1.0', headVersion: '1.1.0',
  headPackageVersion: over.headVersion ?? '1.1.0', nativeReasons: [], appCodeChanged: true, ...over,
});
const ok = (over) => guard.evaluate(input(over)).ok;

test('a native change needs a MAJOR bump', () => {
  const nativeReasons = ['new dependency expo-camera'];
  assert.equal(ok({ nativeReasons }), false);
  assert.equal(ok({ nativeReasons, headVersion: '1.2.0' }), false);
  assert.equal(ok({ nativeReasons, headVersion: '2.0.0' }), true);
  assert.equal(ok({ nativeReasons, baseBranch: 'master', headVersion: '1.9.0' }), false);
});

test('app code into master needs a higher version; into staging it does not', () => {
  assert.equal(ok({ baseBranch: 'master' }), false);
  assert.equal(ok({ baseBranch: 'master', headVersion: '1.0.9' }), false);
  assert.equal(ok({ baseBranch: 'master', headVersion: '1.1.1' }), true);
  assert.equal(ok({ baseBranch: 'master', appCodeChanged: false }), true);
  assert.equal(ok({}), true);
});

test('a malformed version or an out-of-sync package.json is blocked; non-frontend PRs are not checked', () => {
  assert.equal(ok({ headVersion: '1.2' }), false);
  assert.equal(ok({ headVersion: '1.2.0', headPackageVersion: '1.1.0' }), false);
  assert.equal(ok({ files: ['backend/src/a.ts'], headVersion: 'x' }), true);
});

test('dependencies: new ones count unless known JS-only; native ones count on minor or major changes', () => {
  const base = { dependencies: { expo: '~54.0.1', 'react-native': '0.81.5', axios: '^1.0.0' } };
  const changes = (dependencies) => guard.nativeDependencyChanges(base, { dependencies });
  assert.deepEqual(changes({ ...base.dependencies, expo: '~54.0.9', axios: '^2.0.0' }), []);
  assert.deepEqual(changes({ expo: '~54.0.1' }), []);
  assert.equal(changes({ ...base.dependencies, 'expo-camera': '~1.0.0' }).length, 1);
  assert.equal(changes({ ...base.dependencies, 'lottie-thing': '^1.0.0' }).length, 1);
  assert.equal(changes({ ...base.dependencies, expo: '~55.0.0' }).length, 1);
  assert.equal(changes({ ...base.dependencies, 'react-native': '0.82.0' }).length, 1);
});

test('app config: permissions and plugins count; version fields do not', () => {
  const expo = { version: '1.0.0', runtimeVersion: '1.0.0', android: { package: 'a', versionCode: 1 }, extra: {} };
  const changes = (head) => guard.nativeConfigChanges({ production: expo }, { production: head });
  assert.deepEqual(changes({ ...expo, version: '1.5.0', android: { package: 'a', versionCode: 9 }, extra: { r: 1 } }), []);
  assert.equal(changes({ ...expo, android: { package: 'a', permissions: ['CAMERA'] } }).length, 1);
  assert.equal(changes({ ...expo, plugins: ['expo-camera'] }).length, 1);
});

test('test files and docs are not app code; a dependency change is', () => {
  assert.equal(guard.touchesAppCode(['frontend/src/__tests__/a.test.ts', 'frontend/src/tests/setup.tsx', 'docs/x.md']), false);
  assert.equal(guard.touchesAppCode(['frontend/App.tsx']), true);
  const pkg = (v) => ({ dependencies: { axios: v } });
  assert.equal(guard.touchesAppCode(['frontend/package.json'], pkg('1'), pkg('2')), true);
  assert.equal(guard.touchesAppCode(['frontend/package.json'], pkg('1'), pkg('1')), false);
});

test('CI runs the guard on PRs into staging and master', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'version-guard.yml'), 'utf8');
  assert.match(workflow, /branches: \[staging, master\]/);
  assert.match(workflow, /node scripts\/version-guard\.js "origin\/\$BASE_REF" "\$BASE_REF"/);
});

test('end to end on a git repo: a bump passes, a permission without MAJOR fails', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'version-guard-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, stdio: 'pipe' });
  const commit = (version, config = (s) => s) => {
    const current = /"version": "([^"]+)"/.exec(APP_CONFIG)[1];
    fs.writeFileSync(path.join(dir, 'frontend/app.config.js'), config(APP_CONFIG.replace(`"version": "${current}"`, `"version": "${version}"`)));
    fs.writeFileSync(path.join(dir, 'frontend/package.json'), JSON.stringify({ ...PKG, version }));
    git('add', '-A');
    git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-qm', version, '--allow-empty');
  };
  const run = () => spawnSync(process.execPath, [SCRIPT, 'base', 'master'], { cwd: dir, env, encoding: 'utf8' });

  fs.mkdirSync(path.join(dir, 'frontend'));
  git('init', '-q');
  commit('1.1.0');
  git('branch', 'base');
  commit('1.2.0');
  assert.equal(run().status, 0, run().stdout + run().stderr);

  const addPermission = (s) => s.replace('"predictiveBackGestureEnabled": false', '"permissions": ["CAMERA"],\n    "predictiveBackGestureEnabled": false');
  commit('1.3.0', addPermission);
  assert.equal(run().status, 1);
  assert.match(run().stdout, /app config "android" changed/);
  commit('2.0.0', addPermission);
  assert.equal(run().status, 0, run().stdout);

  git('branch', '-f', 'base');
  fs.mkdirSync(path.join(dir, 'frontend/plugins'));
  fs.writeFileSync(path.join(dir, 'frontend/plugins/with-x.js'), 'x');
  commit('2.1.0', addPermission);
  assert.equal(run().status, 1);
  assert.match(run().stdout, /frontend\/plugins\/with-x\.js changed/);
});

// Runs the real detect step of eas-staging.yml in a throwaway repo.
const STAGING_WORKFLOW = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'eas-staging.yml'), 'utf8');
const DETECT_SCRIPT = /- id: diff\n[\s\S]*?run: \|\n([\s\S]*?)\n\n {2}build:/.exec(STAGING_WORKFLOW)[1].replace(/^ {10}/gm, '');

test('staging builds an APK only for a real native change, or when asked manually', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'staging-build-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => execFileSync('git', args, { cwd: dir, env, encoding: 'utf8', stdio: 'pipe' }).trim();
  const write = (file, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), text);
  };
  const current = /"version": "([^"]+)"/.exec(APP_CONFIG)[1];
  const app = (version, config = (s) => s) => {
    write('frontend/app.config.js', config(APP_CONFIG.replace(`"version": "${current}"`, `"version": "${version}"`)));
  };
  const pkg = (version, dependencies = {}) =>
    write('frontend/package.json', JSON.stringify({ version, dependencies: { ...PKG.dependencies, ...dependencies } }));
  const eas = (staging) => write('frontend/eas.json', JSON.stringify({ build: { staging, production: {} } }));
  const commit = () => {
    git('add', '-A');
    git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-qm', 'c', '--allow-empty');
    return git('rev-parse', 'HEAD');
  };
  const detect = (vars) => {
    const output = path.join(dir, '.git', 'out');
    fs.writeFileSync(output, '');
    const run = spawnSync('bash', ['-e', '-c', DETECT_SCRIPT], {
      cwd: dir, encoding: 'utf8', env: { ...env, EVENT: 'push', BUILD_INPUT: '', GITHUB_OUTPUT: output, ...vars },
    });
    assert.equal(run.status, 0, run.stderr);
    return fs.readFileSync(output, 'utf8').trim();
  };
  const built = (change) => {
    const before = git('rev-parse', 'HEAD');
    change();
    return detect({ BEFORE_SHA: before, HEAD_SHA: commit() });
  };

  git('init', '-q');
  write('scripts/version-guard.js', fs.readFileSync(SCRIPT, 'utf8'));
  app('1.1.0');
  pkg('1.1.0');
  eas({ channel: 'staging', env: { A: '1' } });
  commit();

  assert.equal(built(() => { app('1.2.0'); pkg('1.2.0'); }), 'native=false', 'minor bump');
  assert.equal(built(() => write('frontend/src/a.ts', 'x')), 'native=false', 'JavaScript only');
  assert.equal(built(() => eas({ channel: 'staging', env: { A: '2' } })), 'native=false', 'eas env only');
  assert.equal(built(() => write('frontend/package-lock.json', '{}')), 'native=false', 'lock file only');
  assert.equal(built(() => pkg('1.2.0', { 'expo-camera': '~1.0.0' })), 'native=true', 'native dependency');
  const permission = (s) => s.replace('"predictiveBackGestureEnabled": false', '"permissions": ["CAMERA"],\n    "predictiveBackGestureEnabled": false');
  assert.equal(built(() => app('1.2.0', permission)), 'native=true', 'permission');
  assert.equal(built(() => { app('2.0.0', permission); pkg('2.0.0', { 'expo-camera': '~1.0.0' }); }), 'native=true', 'major');
  assert.equal(built(() => write('frontend/assets/icon-staging.png', 'x')), 'native=true', 'staging icon');
  assert.equal(built(() => eas({ channel: 'other' })), 'native=true', 'staging profile');

  for (const file of ['android/build.gradle', 'ios/Podfile', 'plugins/with-x.js', 'google-services.json', 'GoogleService-Info.plist']) {
    assert.equal(built(() => write(`frontend/${file}`, 'x')), 'native=true', file);
  }

  const head = git('rev-parse', 'HEAD');
  // A detection error must not fail the step (the OTA job needs it) nor spend a build.
  assert.equal(detect({ BEFORE_SHA: 'f'.repeat(40), HEAD_SHA: head }), 'native=false');
  assert.equal(detect({ EVENT: 'workflow_dispatch', BUILD_INPUT: 'true', HEAD_SHA: head }), 'native=true');
  assert.equal(detect({ EVENT: 'workflow_dispatch', BUILD_INPUT: 'false', HEAD_SHA: head }), 'native=false');
  assert.equal(detect({ BEFORE_SHA: '0'.repeat(40), HEAD_SHA: head }), 'native=true');
});

test('both eas-publish.yml jobs stamp the release commit and date before using them', () => {
  const workflow = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'eas-publish.yml'), 'utf8');
  const jobs = workflow.slice(workflow.indexOf('\njobs:')).split(/^(?= {2}[\w-]+:$)/m).slice(1);
  assert.equal(jobs.length, 2);
  for (const job of jobs) {
    const commitAt = job.indexOf('echo "RELEASE_COMMIT=$HEAD_SHA" >> "$GITHUB_ENV"');
    const dateAt = job.indexOf('echo "RELEASE_DATE=$(date -u +%Y-%m-%d)" >> "$GITHUB_ENV"');
    const useAt = job.search(/npx expo export|eas build --platform/);
    assert.ok(commitAt > -1 && dateAt > -1 && useAt > Math.max(commitAt, dateAt), job.split('\n')[0]);
    assert.match(job, /HEAD_SHA: \$\{\{ github\.sha \}\}/);
  }
});
