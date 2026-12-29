#!/usr/bin/env node
// Tests for session-start-worktree-cleanup.js decision logic
// (shouldRemove, hasIrreplaceableIgnored).
// Run: node --test .claude/hooks/__tests__/session-start-worktree-cleanup.test.js

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { shouldRemove, hasIrreplaceableIgnored, isManagedLocation } = require('../session-start-worktree-cleanup.js');

const mainRoot = '/work/repo';
const base = {
  worktreePath: path.join(mainRoot, '.claude', 'worktrees', 'feat-x'),
  mainRoot,
  currentRoot: mainRoot,
  branch: 'feat/x',
  status: '',
  mergedHeadSha: 'abc123',
  localHeadSha: 'abc123',
};

test('should remove a clean worktree whose merged PR head equals local HEAD', () => {
  assert.equal(shouldRemove(base), true);
});

test('should remove a worktree whose only ignored files are regenerable build output', () => {
  assert.equal(shouldRemove({ ...base, status: '!! backend/node_modules/\n!! frontend/.expo/' }), true);
});

test('should keep a worktree with uncommitted or untracked files', () => {
  assert.equal(shouldRemove({ ...base, status: '?? notes.md' }), false);
  assert.equal(shouldRemove({ ...base, status: ' M src/a.ts' }), false);
});

test('should keep a worktree holding an ignored env file', () => {
  assert.equal(shouldRemove({ ...base, status: '!! backend/.env.local' }), false);
});

test('should keep a worktree when git status could not be read', () => {
  assert.equal(shouldRemove({ ...base, status: null }), false);
});

test('should keep a worktree with local commits beyond the merged PR head', () => {
  assert.equal(shouldRemove({ ...base, localHeadSha: 'def456' }), false);
});

test('should keep a worktree whose branch has no merged PR', () => {
  assert.equal(shouldRemove({ ...base, mergedHeadSha: '' }), false);
});

test('should keep a detached-HEAD worktree', () => {
  assert.equal(shouldRemove({ ...base, branch: '' }), false);
});

test('should keep worktrees outside the main checkout .claude/worktrees', () => {
  assert.equal(shouldRemove({ ...base, worktreePath: '/elsewhere/feat-x' }), false);
});

test('should keep the worktree the session is running in', () => {
  assert.equal(shouldRemove({ ...base, currentRoot: base.worktreePath }), false);
});

test('should treat only non-regenerable ignored paths as irreplaceable', () => {
  assert.equal(hasIrreplaceableIgnored('!! node_modules/'), false);
  assert.equal(hasIrreplaceableIgnored('!! a/b/node_modules/x'), false);
  assert.equal(hasIrreplaceableIgnored('!! .env'), true);
  assert.equal(hasIrreplaceableIgnored(''), false);
});

test('should remove a clean merged sibling em-wt-* worktree', () => {
  assert.equal(shouldRemove({ ...base, worktreePath: '/work/em-wt-docs' }), true);
  assert.equal(shouldRemove({ ...base, worktreePath: '/work/em-wt145' }), true);
});

test('should refuse a sibling directory that does not match the em-wt pattern', () => {
  assert.equal(shouldRemove({ ...base, worktreePath: '/work/other-dir' }), false);
  assert.equal(shouldRemove({ ...base, worktreePath: '/work/em-other' }), false);
  assert.equal(shouldRemove({ ...base, worktreePath: '/work/em-wt-x/sub' }), false);
});

test('should refuse a path-prefix trick that escapes the sibling location', () => {
  assert.equal(shouldRemove({ ...base, worktreePath: '/work/em-wt-x/../evil' }), false);
  assert.equal(isManagedLocation('/work/em-wt-x/../evil', mainRoot), false);
  assert.equal(isManagedLocation('/work/repo/.claude/worktrees/../../x', mainRoot), false);
});

test('should refuse an em-wt directory that is not a sibling of the main checkout', () => {
  assert.equal(shouldRemove({ ...base, worktreePath: '/elsewhere/em-wt-x' }), false);
  assert.equal(shouldRemove({ ...base, worktreePath: '/work/nested/em-wt-x' }), false);
});

test('should refuse the current sibling worktree, dirty, and head-mismatch sibling worktrees', () => {
  const sib = { ...base, worktreePath: '/work/em-wt-x' };
  assert.equal(shouldRemove({ ...sib, currentRoot: sib.worktreePath }), false);
  assert.equal(shouldRemove({ ...sib, status: '?? a.txt' }), false);
  assert.equal(shouldRemove({ ...sib, localHeadSha: 'zzz' }), false);
  assert.equal(shouldRemove({ ...sib, status: '!! backend/.env' }), false);
});

// ---- review-driven additions (PR #219) ----
const { isRegenerablePath, isPlainDirectory } = require('../session-start-worktree-cleanup.js');

test('should not treat dist/build/coverage nested under arbitrary dirs as regenerable', () => {
  assert.equal(hasIrreplaceableIgnored('!! notes/build/x'), true);
  assert.equal(hasIrreplaceableIgnored('!! src/dist/secrets.env'), true);
  assert.equal(hasIrreplaceableIgnored('!! docs/build/notes.md'), true);
});

test('should treat top-level and workspace-level build output as regenerable', () => {
  assert.equal(isRegenerablePath('dist/'), true);
  assert.equal(isRegenerablePath('frontend/dist/app.js'), true);
  assert.equal(isRegenerablePath('backend/coverage/'), true);
  assert.equal(isRegenerablePath('frontend/node_modules/'), true);
});

test('should refuse a symlinked or missing worktree path', () => {
  const fs = require('node:fs');
  const os = require('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wtc-'));
  fs.mkdirSync(path.join(dir, 'real'));
  fs.symlinkSync(path.join(dir, 'real'), path.join(dir, 'link'));
  assert.equal(isPlainDirectory(path.join(dir, 'real')), true);
  assert.equal(isPlainDirectory(path.join(dir, 'link')), false);
  assert.equal(isPlainDirectory(path.join(dir, 'nope')), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

// End-to-end: run the real script against a throwaway repo with a stub `gh`.
function setupRepo(t, { ghHeadSha }) {
  const fs = require('node:fs');
  const os = require('node:os');
  const { execFileSync } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wtc-e2e-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const main = path.join(root, 'main');
  const git = (cwd, ...a) => execFileSync('git', a, { cwd, encoding: 'utf8' }).trim();
  fs.mkdirSync(main);
  git(main, 'init', '-q', '-b', 'master');
  git(main, 'config', 'user.email', 't@t'); git(main, 'config', 'user.name', 't');
  git(main, 'remote', 'add', 'origin', 'https://github.com/x/y.git');
  fs.writeFileSync(path.join(main, 'a'), '1');
  git(main, 'add', '.'); git(main, 'commit', '-qm', 'init');
  const wt = path.join(root, 'em-wt-demo');
  git(main, 'worktree', 'add', '-q', '-b', 'feat/demo', wt);
  const head = git(wt, 'rev-parse', 'HEAD');
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  const sha = ghHeadSha === 'HEAD' ? head : ghHeadSha;
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh\n[ "$1" = "--version" ] && echo gh && exit 0\necho ${sha}\n`, { mode: 0o755 });
  const run = (...args) => execFileSync(process.execPath, [path.join(__dirname, '..', 'session-start-worktree-cleanup.js'), ...args], {
    cwd: main, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, WORKTREE_CLEANUP_DRY_RUN: '' },
  });
  return { main, wt, git, run, fs };
}

test('should not remove anything with --dry-run but report it would', (t) => {
  const { main, wt, git, run, fs } = setupRepo(t, { ghHeadSha: 'HEAD' });
  const out = run('--dry-run');
  assert.match(out, /would remove 1 worktree/);
  assert.equal(fs.existsSync(wt), true);
  assert.match(git(main, 'branch', '--list', 'feat/demo'), /feat\/demo/);
});

test('should remove a clean merged sibling worktree and its branch when not dry-run', (t) => {
  const { main, wt, git, run, fs } = setupRepo(t, { ghHeadSha: 'HEAD' });
  assert.match(run(), /removed 1 worktree/);
  assert.equal(fs.existsSync(wt), false);
  assert.equal(git(main, 'branch', '--list', 'feat/demo'), '');
});

test('should keep a worktree whose merged PR head differs from local HEAD', (t) => {
  const { wt, run, fs } = setupRepo(t, { ghHeadSha: 'deadbeef' });
  assert.match(run(), /kept 1 merged-PR worktree\(s\): em-wt-demo \(HEAD differs/);
  assert.equal(fs.existsSync(wt), true);
});

test('should keep a worktree holding an ignored non-regenerable file nested under build/', (t) => {
  const { wt, run, fs } = setupRepo(t, { ghHeadSha: 'HEAD' });
  fs.writeFileSync(path.join(wt, '.gitignore'), 'build/\n');
  // commit would change HEAD; keep it untracked-ignored instead via info/exclude
  fs.rmSync(path.join(wt, '.gitignore'));
  const { execFileSync } = require('node:child_process');
  const gitDir = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: wt, encoding: 'utf8' }).trim();
  fs.appendFileSync(path.join(path.resolve(wt, gitDir), 'info', 'exclude'), 'build/\n');
  fs.mkdirSync(path.join(wt, 'notes', 'build'), { recursive: true });
  fs.writeFileSync(path.join(wt, 'notes', 'build', 'keep.txt'), 'precious');
  assert.match(run(), /kept 1 merged-PR worktree\(s\): em-wt-demo \(ignored files\)/);
  assert.equal(fs.existsSync(path.join(wt, 'notes', 'build', 'keep.txt')), true);
});
