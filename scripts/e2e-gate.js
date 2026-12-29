#!/usr/bin/env node
// CI gate: a PR that changes UI code must also add or change a browser (Playwright) or Android (Maestro) test.
//   node scripts/e2e-gate.js <base-sha> <head-sha>
//     env PR_LABELS (JSON array of label names), PR_BASE_REF, PR_HEAD_REF (promotion note only)
// Commit-message trailers (E2E-Exempt: etc.) are deliberately NOT read. The only waiver is the
// `e2e-exempt` PR label, applied by the repo owner. Anything that cannot be computed fails closed.
//
// Only tests CI actually RUNS count (keep in step with .github/workflows/ci.yml and run-maestro-ci.sh):
//   * e2e/regression/**/*.spec.ts (e2e-regression job) and e2e/intelligence-layer.spec.ts (e2e-web job)
//   * maestro-flows/visual/<flow>.yaml (e2e-mobile job), unless listed in maestro-flows/quarantine.txt
// LIMITS: the gate cannot prove the test exercises the changed UI, only that a real one was touched.
'use strict';

const { spawnSync } = require('node:child_process');
const { countTests, countAssertions, hasBannedTestModifier, parseNameStatusZ } = require('./regression-gate');
const { parseLabels } = require('./promotion-source');

const EXEMPT_LABEL = 'e2e-exempt';
const QUARANTINE_PATH = 'maestro-flows/quarantine.txt';
const UI_RE = /^frontend\/(?:App\.tsx|src\/(?:screens|components|navigation|context|hooks)\/.+\.ts|src\/.+\.tsx|src\/i18n\/.+)$/;
const TEST_FILE_RE = /(?:^|\/)__(?:tests|mocks)__\/|\.(?:test|spec)\.[jt]sx?$/;
const PLAYWRIGHT_RE = /^e2e\/(?:regression\/.+|intelligence-layer)\.spec\.ts$/;
const MAESTRO_RE = /^maestro-flows\/visual\/([^/]+)\.yaml$/;
const JS_TOKEN_RE = /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g;

function isUiFile(file) {
  return UI_RE.test(file) && !TEST_FILE_RE.test(file);
}
/** Source without comments or whitespace, string-aware so route globs like '**\/api/*' survive. */
function normalizeSpec(src) {
  return String(src).replace(JS_TOKEN_RE, (_, str) => str || '').replace(/\s+/g, '');
}
/** Comments removed and strings blanked, so test/expect calls are only counted in real code. */
function codeOnly(src) {
  return String(src).replace(JS_TOKEN_RE, (_, str) => (str ? "''" : ''));
}
function normalizeFlow(src) {
  return String(src).replace(/^\s*#.*$/gm, '').replace(/\s+#[^"'\n]*$/gm, '').replace(/\s+/g, '');
}
function quarantinedFlows(text) {
  return new Set(String(text || '').split('\n').map((l) => l.trim().split(/\s+/)[0]).filter((n) => n && !n.startsWith('#')));
}
function testKind(file, quarantined) {
  if (PLAYWRIGHT_RE.test(file)) return 'playwright';
  const flow = MAESTRO_RE.exec(file);
  return flow && !quarantined.has(flow[1]) ? 'maestro' : null;
}
/** Maestro assert steps (nested ones too) that are not marked `optional: true`. */
function countFlowAsserts(src) {
  const lines = String(src).replace(/^\s*#.*$/gm, '').replace(/\s+#[^"'\n]*$/gm, '').split('\n').filter((l) => l.trim());
  return lines.filter((line, i) => {
    const step = /^(\s*)-\s*(?:assert\w+|extendedWaitUntil)\b/.exec(line);
    if (!step) return false;
    // The step's block: its own line plus everything indented deeper.
    let end = i + 1;
    while (end < lines.length && lines[end].search(/\S/) > step[1].length) end += 1;
    return !/\boptional\s*:\s*true\b/.test(lines.slice(i, end).join('\n'));
  }).length;
}
/** [tests, assertions] that really run; a flow counts as one test. */
function strength(kind, src) {
  if (kind === 'maestro') return [1, countFlowAsserts(src)];
  const code = codeOnly(src);
  return [countTests(code), countAssertions(code)];
}
function isRealTest(kind, src) {
  if (strength(kind, src).some((n) => n < 1)) return false;
  return kind === 'maestro' || !hasBannedTestModifier(codeOnly(src));
}

/** changes: [{status, path}] with renames split into D + A. io: {readNew(path), readBase(path)}. */
function qualifyingTests(changes, io, quarantined = new Set()) {
  const normalize = { playwright: normalizeSpec, maestro: normalizeFlow };
  // Content of every removed test file: an "added" copy of one is a move, not a new test.
  const removed = new Set();
  for (const c of changes) {
    if (c.status !== 'D') continue;
    const src = io.readBase(c.path);
    if (src != null) removed.add(c.path.endsWith('.yaml') ? normalizeFlow(src) : normalizeSpec(src));
  }
  return changes.filter((c) => {
    const kind = c.status === 'A' || c.status === 'M' ? testKind(c.path, quarantined) : null;
    if (!kind) return false;
    const after = io.readNew(c.path);
    if (after == null || !isRealTest(kind, after)) return false;
    const norm = normalize[kind](after);
    if (c.status === 'A') return !removed.has(norm);
    const before = io.readBase(c.path);
    if (before == null) return true;
    const old = strength(kind, before);
    // Trimming a test is not adding coverage: neither count may drop.
    return normalize[kind](before) !== norm && strength(kind, after).every((n, i) => n >= old[i]);
  }).map((c) => c.path);
}

function evaluateE2eGate(changes, io, { labels = [], quarantined = new Set() } = {}) {
  const ui = changes.filter((c) => isUiFile(c.path)).map((c) => c.path);
  if (!ui.length) return { ok: true, reason: 'no UI code changed' };
  const tests = qualifyingTests(changes, io, quarantined);
  if (tests.length) return { ok: true, reason: `${ui.length} UI file(s) changed; browser/Android test(s) added or changed: ${tests.join(', ')}` };
  if (labels.includes(EXEMPT_LABEL)) return { ok: true, reason: `WAIVED by the '${EXEMPT_LABEL}' PR label (repo owner's exception); UI files without a test: ${ui.join(', ')}` };
  return {
    ok: false,
    reason: [
      'This PR changes UI code but adds or changes no browser or Android test that CI runs.',
      `UI files: ${ui.join(', ')}`,
      'Fix: add or change a Playwright spec (e2e/regression/*.spec.ts) or a Maestro flow (maestro-flows/visual/*.yaml, not quarantined), with a real assertion.',
      'Optional Maestro assertions, edits that reduce tests or assertions, deletions, moves, screenshots (png), comment-only edits and commit-message trailers (E2E-Exempt etc.) do not count.',
      `The only exception is the '${EXEMPT_LABEL}' PR label, which is for the REPO OWNER to apply. Agents and authors must not add it.`,
    ].join('\n'),
  };
}

// ---------- git plumbing ----------
function git(args, cwd) {
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${args[0]} failed: ${(r.stderr || (r.error && r.error.message) || '').trim()}`);
  return r.stdout;
}
/** Files the PR changes (since the merge base) AND that still differ from the base tip. */
function diffRange(base, head, cwd) {
  const mergeBase = git(['merge-base', base, head], cwd).trim();
  const list = (from) => parseNameStatusZ(git(['diff', '--name-status', '-z', '--no-renames', from, head, '--'], cwd));
  // Drops changes already on the base (cherry-picked hotfixes, squash-merged promotions).
  const differsFromBase = new Set(list(base).map((c) => c.path));
  return { mergeBase, changes: list(mergeBase).filter((c) => differsFromBase.has(c.path)) };
}
function run(base, head, env, cwd = process.cwd()) {
  if (!base || !head) return { ok: false, reason: 'usage: e2e-gate.js <base-sha> <head-sha> (failing closed)' };
  try {
    const { mergeBase, changes } = diffRange(base, head, cwd);
    const read = (rev) => (file) => git(['show', `${rev}:${file}`], cwd);
    const hasQuarantine = git(['ls-tree', '--name-only', head, '--', QUARANTINE_PATH], cwd).trim() !== '';
    const quarantined = quarantinedFlows(hasQuarantine ? read(head)(QUARANTINE_PATH) : '');
    return evaluateE2eGate(changes, { readNew: read(head), readBase: read(mergeBase) }, { labels: parseLabels(env.PR_LABELS), quarantined });
  } catch (e) {
    return { ok: false, reason: `cannot compute the PR diff, failing closed. ${e.message}` };
  }
}

module.exports = { isUiFile, normalizeSpec, normalizeFlow, quarantinedFlows, qualifyingTests, evaluateE2eGate, run };

if (require.main === module) {
  const [base, head] = process.argv.slice(2);
  if (process.env.PR_BASE_REF === 'master' && process.env.PR_HEAD_REF === 'staging') {
    console.log('[e2e-gate] staging -> master promotion: this checks the combined diff only; per-change enforcement is on PRs into staging.');
  }
  const result = run(base, head, process.env);
  console.log(`[e2e-gate] ${result.ok ? 'OK' : 'BLOCKED'}: ${result.reason}`);
  process.exit(result.ok ? 0 : 1);
}
