'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { main, ineligibleReasons, missingChecks, REQUIRED_CHECKS } = require('../dependabot-automerge');

const root = path.join(__dirname, '..', '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

const dep = (over = {}) => ({
  dependencyName: 'axios', updateType: 'version-update:semver-patch', prevVersion: '1.2.0',
  packageEcosystem: 'npm_and_yarn', directory: '/backend', ...over,
});
const protectedBranch = (contexts) => ({
  protection: { enabled: true, required_status_checks: { enforcement_level: 'non_admins', contexts } },
});
const ENV = {
  REPO: 'o/r', BASE_REF: 'staging', PR_NUMBER: '7', HEAD_SHA: 'abc', GH_TOKEN: 'read', AUTOMERGE_TOKEN: 'write',
  UPDATED_DEPENDENCIES: JSON.stringify([dep()]),
};

function fakeGh({ contexts = REQUIRED_CHECKS, author = 'dependabot[bot]', failRead = false } = {}) {
  const merges = [];
  const gh = (args, token) => {
    if (args[0] !== 'api') { merges.push({ args, token }); return ''; }
    if (failRead) throw new Error('HTTP 403');
    if (args[1].includes('/commits')) return JSON.stringify([{ author: { login: author } }]);
    if (args[1].includes('/rules/')) return '[]';
    return JSON.stringify(protectedBranch(contexts));
  };
  return { gh, merges };
}

test('patch and minor npm updates are eligible', () => {
  assert.deepEqual(ineligibleReasons([dep(), dep({ updateType: 'version-update:semver-minor' })]), []);
});

test('majors, unknowns, manual packages, 0.x minors, actions and untested dirs are not eligible', () => {
  const names = ['expo', 'expo-updates', '@expo/metro', 'react', 'react-dom', 'react-native', 'react-native-web', 'prisma', '@prisma/client'];
  for (const dependencyName of names) assert.notDeepEqual(ineligibleReasons([dep({ dependencyName })]), [], dependencyName);
  const bad = [
    { updateType: 'version-update:semver-major' }, { updateType: null },
    { updateType: 'version-update:semver-minor', prevVersion: '0.21.2' },
    { packageEcosystem: 'github_actions' }, { directory: '/mcp-database-server' },
  ];
  for (const over of bad) assert.notDeepEqual(ineligibleReasons([dep(), dep(over)]), [], JSON.stringify(over));
  assert.notDeepEqual(ineligibleReasons([]), []);
  assert.notDeepEqual(ineligibleReasons(null), []);
});

test('required checks come from enabled protection or rulesets only', () => {
  assert.deepEqual(missingChecks(protectedBranch(REQUIRED_CHECKS), []), []);
  assert.deepEqual(missingChecks({ protection: { enabled: false, required_status_checks: { contexts: REQUIRED_CHECKS } } }, []), REQUIRED_CHECKS);
  assert.deepEqual(missingChecks({}, [{ type: 'required_status_checks', parameters: { required_status_checks: REQUIRED_CHECKS.map((context) => ({ context })) } }]), []);
});

test('eligible PR gets squash auto-merge pinned to the head commit, with the dedicated token', () => {
  const { gh, merges } = fakeGh();
  assert.equal(main(ENV, gh).merged, true);
  assert.deepEqual(merges, [{ args: ['pr', 'merge', '7', '--repo', 'o/r', '--auto', '--squash', '--match-head-commit', 'abc'], token: 'write' }]);
});

test('fails closed on a missing check, unreadable protection, missing token or wrong base', () => {
  const cases = [
    [ENV, fakeGh({ contexts: REQUIRED_CHECKS.slice(1) }), /backend-test/],
    [ENV, fakeGh({ failRead: true }), /403/],
    [{ ...ENV, AUTOMERGE_TOKEN: '' }, fakeGh(), /DEPENDABOT_AUTOMERGE_TOKEN/],
    [{ ...ENV, BASE_REF: 'master' }, fakeGh(), /not staging/],
  ];
  for (const [env, { gh, merges }, error] of cases) {
    assert.throws(() => main(env, gh), error);
    assert.deepEqual(merges, []);
  }
});

test('ineligible or tampered PR only withdraws auto-merge', () => {
  for (const [env, fake] of [
    [ENV, fakeGh({ author: 'someone' })],
    [{ ...ENV, UPDATED_DEPENDENCIES: JSON.stringify([dep({ dependencyName: 'expo' })]) }, fakeGh()],
  ]) {
    assert.equal(main(env, fake.gh).merged, false);
    assert.equal(fake.merges.length, 1);
    assert.ok(fake.merges[0].args.includes('--disable-auto'));
  }
});

test('workflow keeps its safety properties', () => {
  const text = read('.github/workflows/dependabot-automerge.yml').replace(/^\s*#.*$/gm, '');
  assert.doesNotMatch(text, /pull_request_target|:\s*write\b|head\.ref|ref:.*head/);
  assert.match(text, /github\.event\.pull_request\.user\.login == 'dependabot\[bot\]'/);
  assert.match(text, /ref: \$\{\{ github\.event\.pull_request\.base\.sha \}\}/);
  assert.match(text, /dependabot\/fetch-metadata@[0-9a-f]{40}\b/);
});

test('every dependabot entry targets staging', () => {
  const entries = read('.github/dependabot.yml').split(/^  - package-ecosystem:/m).slice(1);
  assert.equal(entries.length, 5);
  for (const entry of entries) assert.match(entry, /target-branch: "staging"/);
});
