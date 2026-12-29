'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { isUiFile, normalizeSpec, quarantinedFlows, evaluateE2eGate, run } = require('../e2e-gate');

const UI = 'frontend/src/screens/HomeScreen.tsx';
const SPEC = 'e2e/regression/issue-1-x.spec.ts';
const FLOW = 'maestro-flows/visual/home.yaml';
const GOOD_SPEC = "test('x', async ({ page }) => { await page.route('**/api/*', f); await expect(page).toHaveURL('/'); });";
const GOOD_FLOW = 'appId: a\n---\n- launchApp\n- assertVisible: Home\n';
const ch = (status, p) => ({ status, path: p });
const gate = (changes, files = {}, old = {}, opts) => evaluateE2eGate(changes, {
  readNew: (p) => files[p] ?? null,
  readBase: (p) => old[p] ?? null,
}, opts);

test('UI paths: listed directories and App.tsx only, tests excluded', () => {
  for (const p of [UI, 'frontend/App.tsx', 'frontend/src/hooks/useX.ts', 'frontend/src/screens/E/components/A.tsx', 'frontend/src/context/A.tsx', 'frontend/src/navigation/n.ts', 'frontend/src/components/B.tsx']) assert.ok(isUiFile(p), p);
  for (const p of ['frontend/src/screens/__tests__/A.test.tsx', 'frontend/src/components/A.test.tsx', 'frontend/src/services/a.ts', 'backend/src/screens/a.ts', 'frontend/src/components/a.png']) assert.ok(!isUiFile(p), p);
});

test('non-UI change passes; UI change alone fails and names the label', () => {
  assert.ok(gate([ch('M', 'backend/src/a.ts')]).ok);
  for (const status of ['A', 'M', 'D']) {
    const r = gate([ch(status, UI)]);
    assert.ok(!r.ok);
    assert.match(r.reason, /e2e-exempt.*REPO OWNER/);
  }
});

test('added or modified real spec or flow satisfies', () => {
  assert.ok(gate([ch('M', UI), ch('A', SPEC)], { [SPEC]: GOOD_SPEC }).ok);
  assert.ok(gate([ch('M', UI), ch('M', SPEC)], { [SPEC]: GOOD_SPEC }, { [SPEC]: "test('old', () => expect(1).toBe(1));" }).ok);
  assert.ok(gate([ch('M', UI), ch('A', FLOW)], { [FLOW]: GOOD_FLOW }).ok);
});

test('tests CI does not run, or unit tests, do not satisfy', () => {
  for (const p of ['e2e/new.spec.ts', 'maestro-flows/on-hold-email-verification/tc1.yaml', 'maestro-flows/staging/a.yaml', 'maestro-flows/shared/a.yaml', 'maestro-flows/visual/home.png', 'frontend/src/__tests__/regression/issue-1-x.test.tsx']) {
    assert.ok(!gate([ch('M', UI), ch('A', p)], { [p]: p.endsWith('.yaml') ? GOOD_FLOW : GOOD_SPEC }).ok, p);
  }
});

test('quarantined flow does not satisfy', () => {
  const quarantined = quarantinedFlows('# c\nhome  #12 flaky\n');
  assert.ok(!gate([ch('M', UI), ch('M', FLOW)], { [FLOW]: GOOD_FLOW }, {}, { quarantined }).ok);
});

test('deletions, moves, comment/whitespace-only edits and vacuous or skipped tests do not satisfy', () => {
  assert.ok(!gate([ch('M', UI), ch('D', SPEC)], {}, { [SPEC]: GOOD_SPEC }).ok);
  const moved = 'e2e/regression/issue-2-y.spec.ts';
  assert.ok(!gate([ch('M', UI), ch('D', SPEC), ch('A', moved)], { [moved]: GOOD_SPEC }, { [SPEC]: GOOD_SPEC }).ok);
  assert.ok(!gate([ch('M', UI), ch('M', SPEC)], { [SPEC]: `// note\n/* more */\n${GOOD_SPEC}\n\n` }, { [SPEC]: GOOD_SPEC }).ok);
  assert.ok(!gate([ch('M', UI), ch('M', FLOW)], { [FLOW]: `# note\n${GOOD_FLOW}\n` }, { [FLOW]: GOOD_FLOW }).ok);
  for (const bad of ['', `// ${GOOD_SPEC}`, "test('x', () => {});", "test.skip('x', () => expect(1).toBe(1));", "const s = \"test('x', () => expect(1))\";"]) {
    assert.ok(!gate([ch('M', UI), ch('A', SPEC)], { [SPEC]: bad }).ok, bad);
  }
  assert.ok(!gate([ch('M', UI), ch('A', FLOW)], { [FLOW]: 'appId: a\n---\n- launchApp\n' }).ok);
});

test('normalizeSpec keeps glob strings and // inside strings', () => {
  assert.notStrictEqual(normalizeSpec("go('**/a/*'); one(); /* c */"), normalizeSpec("go('**/a/*'); two(); /* c */"));
  assert.match(normalizeSpec("go('http://x')"), /http:\/\/x/);
});

test('only the exact owner label waives', () => {
  assert.ok(gate([ch('M', UI)], {}, {}, { labels: ['e2e-exempt'] }).ok);
  assert.ok(!gate([ch('M', UI)], {}, {}, { labels: ['E2E-exempt-please', 'bug'] }).ok);
});

function repo(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-gate-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: dir, encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stderr);
    return r.stdout.trim();
  };
  const commit = (files, msg = 'c') => {
    for (const [p, body] of Object.entries(files)) {
      fs.mkdirSync(path.join(dir, path.dirname(p)), { recursive: true });
      fs.writeFileSync(path.join(dir, p), body);
    }
    git('add', ...Object.keys(files));
    git('commit', '-qm', msg);
    return git('rev-parse', 'HEAD');
  };
  git('init', '-q');
  return { dir, git, commit };
}

test('git range: trailers do not waive; a test added in the range passes; bad sha fails closed', (t) => {
  const { dir, commit } = repo(t);
  const base = commit({ 'README.md': 'x' });
  const uiOnly = commit({ [UI]: 'a' }, 'feat: ui\n\nE2E-Exempt: no\nVisual-Regression-Exempt: no');
  assert.ok(!run(base, uiOnly, {}, dir).ok);
  assert.ok(run(base, uiOnly, { PR_LABELS: '["e2e-exempt"]' }, dir).ok);
  assert.ok(run(base, commit({ [SPEC]: GOOD_SPEC }), {}, dir).ok);
  const bad = run('0'.repeat(40), uiOnly, {}, dir);
  assert.ok(!bad.ok);
  assert.match(bad.reason, /failing closed/);
  assert.ok(!run('', uiOnly, {}, dir).ok);
});

test('git range: a spec already on the base (cherry-picked) does not cover new UI in a promotion', (t) => {
  const { dir, git, commit } = repo(t);
  const root = commit({ 'README.md': 'x' });
  git('checkout', '-qb', 'staging');
  commit({ [SPEC]: GOOD_SPEC });
  const head = commit({ [UI]: 'a' });
  git('checkout', '-qb', 'main2', root);
  const base = commit({ [SPEC]: GOOD_SPEC }, 'hotfix');
  assert.ok(!run(base, head, {}, dir).ok);
});

test('a modified spec or flow that drops tests or assertions does not satisfy', () => {
  const two = `${GOOD_SPEC}\ntest('y', () => { expect(1).toBe(1); expect(2).toBe(2); });`;
  for (const after of [GOOD_SPEC, two.replace('expect(2).toBe(2);', ''), two.replace("test('y'", "helper('y'")]) {
    assert.ok(!gate([ch('M', UI), ch('M', SPEC)], { [SPEC]: after }, { [SPEC]: two }).ok, after);
  }
  const flow = `${GOOD_FLOW}- assertVisible: About\n`;
  assert.ok(!gate([ch('M', UI), ch('M', FLOW)], { [FLOW]: GOOD_FLOW }, { [FLOW]: flow }).ok);
  assert.ok(!gate([ch('M', UI), ch('M', FLOW)], { [FLOW]: `${GOOD_FLOW}- assertVisible:\n    text: About\n    optional: true\n` }, { [FLOW]: flow }).ok);
});

test('optional Maestro assertions do not count', () => {
  const head = 'appId: a\n---\n- launchApp\n';
  for (const step of [
    '- assertVisible:\n    text: Home\n    optional: true\n',
    '- assertVisible: { text: Home, optional: true }\n',
    '- extendedWaitUntil:\n    visible:\n      id: x\n    timeout: 5\n    optional: true # why\n',
  ]) {
    assert.ok(!gate([ch('M', UI), ch('A', FLOW)], { [FLOW]: head + step }).ok, step);
    assert.ok(gate([ch('M', UI), ch('A', FLOW)], { [FLOW]: `${head}${step}- assertVisible: Home\n` }).ok, step);
  }
  // A following optional step must not disqualify the assertion before it.
  assert.ok(gate([ch('M', UI), ch('A', FLOW)], { [FLOW]: `${GOOD_FLOW}- tapOn:\n    text: Wait\n    optional: true\n` }).ok);
});

test('any non-test tsx under src and anything non-test under i18n is UI', () => {
  for (const p of ['frontend/src/theme/Button.tsx', 'frontend/src/Root.tsx', 'frontend/src/i18n/strings.ts', 'frontend/src/i18n/locales/fr.json']) assert.ok(isUiFile(p), p);
  for (const p of ['frontend/src/i18n/__tests__/a.ts', 'frontend/src/i18n/a.test.js', 'frontend/src/utils/__tests__/A.tsx', 'frontend/src/theme/A.test.tsx', 'frontend/src/utils/a.ts']) assert.ok(!isUiFile(p), p);
});
