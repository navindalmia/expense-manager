'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { declaredVersions, findProblems } = require('../runtime-eol');

const root = path.join(__dirname, '..', '..');
const releases = {
  nodejs: [{ name: '24', eolFrom: '2028-04-30' }, { name: '22', eolFrom: '2027-04-30' }],
  postgresql: [{ name: '17', eolFrom: '2029-11-08' }],
};
const today = new Date('2026-12-30T00:00:00Z');
const node = (version) => ({ product: 'nodejs', version, file: 'f' });
const pg = { product: 'postgresql', version: '17', file: 'f' };

test('passes when every declared version has more than 6 months left', () => {
  assert.deepEqual(findProblems([node('24'), pg], releases, today), []);
});

test('fails within 6 months of end of life, on unknown versions and when nothing is found', () => {
  assert.match(findProblems([node('22'), pg], releases, today)[0], /2027-04-30/);
  assert.match(findProblems([node('99'), pg], releases, today)[0], /no known/);
  assert.equal(findProblems([], releases, today).length, 2);
});

test('reads versions from a fixture repo', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eol-'));
  fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.nvmrc'), '24\n');
  fs.writeFileSync(path.join(dir, '.github', 'workflows', 'a.yml'), '  node-version: "20"\n  image: postgres:17-alpine\n');
  assert.deepEqual(declaredVersions(dir).map((d) => `${d.product}:${d.version}`).sort(), ['nodejs:20', 'nodejs:24', 'postgresql:17']);
  fs.rmSync(dir, { recursive: true });
});

test('repo workflows take Node from .nvmrc and all declared Node majors match it', () => {
  const major = fs.readFileSync(path.join(root, '.nvmrc'), 'utf8').trim();
  const dir = path.join(root, '.github', 'workflows');
  for (const name of fs.readdirSync(dir)) {
    const text = fs.readFileSync(path.join(dir, name), 'utf8');
    assert.doesNotMatch(text, /^\s*node-version:/m, name);
    const setups = (text.match(/uses:\s*actions\/setup-node@/g) || []).length;
    assert.equal((text.match(/^\s*node-version-file: \.nvmrc$/gm) || []).length, setups, name);
  }
  for (const d of declaredVersions(root).filter((v) => v.product === 'nodejs')) assert.equal(d.version, major, d.file);
});

test('every file known to declare a version is still read', () => {
  const files = new Set(declaredVersions(root).map((d) => `${d.product}:${d.file}`));
  for (const expected of [
    'nodejs:.nvmrc', 'nodejs:frontend/eas.json', 'nodejs:mcp-database-server/package.json',
    'nodejs:.devcontainer/docker-compose.dev.yml', 'postgresql:docker-compose.yml',
    'postgresql:.github/workflows/ci.yml',
  ]) assert.ok(files.has(expected), expected);
});

test('every dependabot entry targets staging and npm entries have a cooldown', () => {
  const text = fs.readFileSync(path.join(root, '.github', 'dependabot.yml'), 'utf8');
  const entries = text.split(/^  - package-ecosystem:/m).slice(1);
  assert.equal(entries.length, 5);
  for (const entry of entries) {
    assert.match(entry, /target-branch: "staging"/);
    if (entry.startsWith(' "npm"')) assert.match(entry, /cooldown:\n\s+default-days: 7/);
  }
});
