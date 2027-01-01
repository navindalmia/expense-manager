'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { profileApiUrl, verifyBundles } = require('../eas-bundle-check');

const URL = 'https://api.example.test/api';
const SCRIPT = path.join(__dirname, '../eas-bundle-check.js');
const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

function fakeExport(bundles) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eas-bundle-'));
  const fileMetadata = {};
  for (const [platform, content] of Object.entries(bundles)) {
    fs.writeFileSync(path.join(dir, `${platform}.hbc`), content);
    fileMetadata[platform] = { bundle: `${platform}.hbc` };
  }
  fs.writeFileSync(path.join(dir, 'metadata.json'), JSON.stringify({ fileMetadata }));
  return dir;
}

test('passes when both bundles contain the URL', () => {
  assert.deepEqual(verifyBundles(fakeExport({ android: `x${URL}y`, ios: URL }), URL), []);
});

test('fails when one bundle lacks the URL', () => {
  const problems = verifyBundles(fakeExport({ android: URL, ios: 'nothing' }), URL);
  assert.deepEqual(problems, [`ios bundle does not contain ${URL}`]);
});

test('fails when a platform is missing or the URL is empty', () => {
  assert.equal(verifyBundles(fakeExport({ android: URL }), URL).length, 1);
  assert.equal(verifyBundles(fakeExport({ android: URL, ios: URL }), '').length, 1);
});

test('profile URL is read from eas.json and a missing one throws', () => {
  const eas = { build: { preview: { env: { EXPO_PUBLIC_API_BASE_URL: URL } } } };
  assert.equal(profileApiUrl(eas, 'preview'), URL);
  assert.throws(() => profileApiUrl(eas, 'production'), /production/);
});

test('CLI verify exits 1 for a bundle without the URL and 0 for a good one', () => {
  const bad = run('verify', fakeExport({ android: URL, ios: 'nothing' }), URL);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /ios bundle does not contain/);
  assert.equal(run('verify', fakeExport({ android: URL, ios: URL }), URL).status, 0);
});

test('CLI url exits 1 for an unknown profile', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eas-json-'));
  const file = path.join(dir, 'eas.json');
  fs.writeFileSync(file, JSON.stringify({ build: {} }));
  const result = run('url', file, 'nope');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /build\.nope/);
});
