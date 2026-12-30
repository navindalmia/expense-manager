#!/usr/bin/env node
/**
 * SessionStart hook: removes agent/feature worktrees (and their local
 * branch) once the branch's PR has been MERGED, so finished worktrees
 * stop piling up (26 had accumulated by 2026-10-14).
 *
 * Removal is deliberately conservative -- a worktree is only removed when
 * ALL of these hold (see shouldRemove):
 *   - it lives in a managed location (see isManagedLocation): under
 *     <main checkout>/.claude/worktrees/, or as a sibling directory of the
 *     main checkout whose name matches SIBLING_WORKTREE_PATTERN (em-wt-*),
 *     and it is not the checkout this session runs in
 *   - it is on a named branch (detached HEADs may hold unpushed work)
 *   - `git status --porcelain` is empty (no modified or untracked files)
 *   - it holds no git-ignored files other than regenerable build output
 *     (an ignored .env.local or notes file would be deleted with it)
 *   - its branch has a MERGED PR whose head commit equals the local HEAD
 *     (so no local commits were made after the PR merged)
 * Anything else is left alone; the stale-check hook still reports it.
 *
 * Every git/gh call has a timeout and the whole pass has a deadline, so a
 * hung network call cannot stall session start. Silent (exit 0) if
 * git/gh are unavailable or this is not a GitHub repo. Never uses --force:
 * git itself refuses to remove a dirty or locked worktree.
 *
 * Kept-but-merged worktrees (dirty, HEAD mismatch, ignored files) are
 * reported in one line so the owner sees what blocks cleanup. Pass
 * --dry-run (or set WORKTREE_CLEANUP_DRY_RUN=1) to print what WOULD be
 * removed without removing anything.
 *
 * Known limit: it cannot tell whether another live session has its cwd
 * inside a merged, clean worktree.
 */

const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CALL_TIMEOUT_MS = 20000;
const PASS_DEADLINE_MS = 60000;
// Dependency/cache dirs are regenerable at any depth; generic output names
// (dist/build/coverage) only at the top level or directly under a workspace,
// so notes/build/x or src/dist/secrets.env are NOT mistaken for build output.
const ANYWHERE_REGENERABLE = ['node_modules', '.expo'];
const OUTPUT_DIRS = ['dist', 'build', 'coverage'];
const WORKSPACE_DIRS = ['frontend', 'backend', 'e2e', 'mcp-database-server'];
// Hard stop for the whole pass: per-call timeouts are clamped to what is left.
let passDeadlineAt = Infinity;
// Sibling worktrees of the main checkout (e.g. ../em-wt-docs) are managed only
// when their whole basename matches this. Deliberately NOT a loose 'em-' prefix.
const SIBLING_WORKTREE_PATTERN = /^em-wt[A-Za-z0-9._-]*$/;

// True when worktreePath is a normalized absolute path inside a managed location.
function isManagedLocation(worktreePath, mainRoot) {
  if (!path.isAbsolute(worktreePath) || path.resolve(worktreePath) !== worktreePath) return false;
  const managedDir = path.join(mainRoot, '.claude', 'worktrees') + path.sep;
  if (worktreePath.startsWith(managedDir)) return true;
  return path.dirname(worktreePath) === path.dirname(mainRoot)
    && SIBLING_WORKTREE_PATTERN.test(path.basename(worktreePath));
}

function run(cmd, args, cwd) {
  try {
    return execFileSync(cmd, args, {
      encoding: 'utf8',
      cwd,
      timeout: Math.max(1, Math.min(CALL_TIMEOUT_MS, passDeadlineAt - Date.now())),
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

// `git status --porcelain --ignored` lists ignored paths as "!! <path>".
// Returns true when any ignored path is something other than regenerable output.
function hasIrreplaceableIgnored(statusOutput) {
  return statusOutput
    .split('\n')
    .filter((l) => l.startsWith('!! '))
    .map((l) => l.slice(3).replace(/\/$/, ''))
    .some((p) => !isRegenerablePath(p));
}

function isRegenerablePath(p) {
  const segs = p.split('/');
  if (segs.some((seg) => ANYWHERE_REGENERABLE.includes(seg))) return true;
  if (OUTPUT_DIRS.includes(segs[0])) return true;
  return segs.length > 1 && WORKSPACE_DIRS.includes(segs[0]) && OUTPUT_DIRS.includes(segs[1]);
}

// A symlinked or missing path is never removed: `git worktree remove` on a
// symlink can delete the target's contents.
function isPlainDirectory(p) {
  try { return fs.lstatSync(p).isDirectory(); } catch { return false; }
}

function shouldRemove({ worktreePath, mainRoot, currentRoot, branch, status, mergedHeadSha, localHeadSha }) {
  if (!isManagedLocation(worktreePath, mainRoot)) return false;
  if (worktreePath === currentRoot) return false;
  if (!branch) return false;
  if (status === null || status === undefined) return false;
  if (status.split('\n').some((l) => l !== '' && !l.startsWith('!! '))) return false;
  if (hasIrreplaceableIgnored(status)) return false;
  if (!mergedHeadSha || !localHeadSha) return false;
  return mergedHeadSha === localHeadSha;
}

function listWorktrees(cwd) {
  const out = run('git', ['worktree', 'list', '--porcelain'], cwd) || '';
  return out.split('\n\n').filter(Boolean).map((block) => {
    const lines = block.split('\n');
    const pick = (prefix) => (lines.find((l) => l.startsWith(prefix)) || '').slice(prefix.length);
    return { path: pick('worktree '), branch: pick('branch refs/heads/') };
  });
}

function main() {
  passDeadlineAt = Date.now() + PASS_DEADLINE_MS;
  const currentRoot = run('git', ['rev-parse', '--show-toplevel']);
  if (!currentRoot) return;
  const remote = run('git', ['remote', 'get-url', 'origin'], currentRoot);
  if (!remote || !remote.includes('github.com')) return;
  if (!run('gh', ['--version'])) return;

  // The first entry is always the main checkout, even when run from a linked worktree.
  const worktrees = listWorktrees(currentRoot);
  if (worktrees.length === 0) return;
  const mainRoot = worktrees[0].path;

  const dryRun = process.argv.includes('--dry-run') || process.env.WORKTREE_CLEANUP_DRY_RUN === '1';
  const removed = [];
  const kept = [];
  let skipped = 0;
  for (const [idx, wt] of worktrees.slice(1).entries()) {
    if (Date.now() >= passDeadlineAt) { skipped = worktrees.length - 1 - idx; break; }
    if (!wt.branch) continue;
    if (!isManagedLocation(wt.path, mainRoot) || wt.path === currentRoot) continue;
    if (!isPlainDirectory(wt.path)) continue;
    // Cheap checks first; the slow ignored-file scan only runs for a worktree
    // that is otherwise ready to remove.
    const porcelain = run('git', ['status', '--porcelain'], wt.path);
    const localHeadSha = run('git', ['rev-parse', 'HEAD'], wt.path);
    const mergedHeadSha = run('gh', [
      'pr', 'list', '--head', wt.branch, '--state', 'merged', '--json', 'headRefOid', '--jq', '.[0].headRefOid // empty',
    ], mainRoot);
    if (!mergedHeadSha) continue; // no merged PR: not a cleanup candidate, nothing to report
    const name = path.basename(wt.path);
    if (porcelain === null) { kept.push(`${name} (git status failed)`); continue; }
    if (porcelain !== '') { kept.push(`${name} (dirty)`); continue; }
    if (mergedHeadSha !== localHeadSha) { kept.push(`${name} (HEAD differs from merged PR head)`); continue; }
    const status = run('git', ['status', '--porcelain', '--ignored'], wt.path);
    const decision = { worktreePath: wt.path, mainRoot, currentRoot, branch: wt.branch, status, mergedHeadSha, localHeadSha };
    if (!shouldRemove(decision)) { kept.push(`${name} (${status === null ? 'ignored-file scan failed' : 'ignored files'})`); continue; }
    if (Date.now() >= passDeadlineAt) { skipped = worktrees.length - 1 - idx; break; }
    if (dryRun) { removed.push(`${name} (${wt.branch})`); continue; }
    if (run('git', ['worktree', 'remove', wt.path], mainRoot) === null) { kept.push(`${name} (removal failed or timed out)`); continue; }
    const branchGone = run('git', ['branch', '-D', wt.branch], mainRoot) !== null;
    removed.push(`${name} (${wt.branch}${branchGone ? '' : ', local branch NOT deleted'})`);
  }

  const verb = dryRun ? 'would remove' : 'removed';
  if (removed.length > 0) {
    console.log(`Worktree cleanup${dryRun ? ' [dry-run]' : ''}: ${verb} ${removed.length} worktree(s) whose PR is merged: ${removed.join(', ')}.`);
  }
  if (skipped > 0) console.log(`Worktree cleanup: deadline reached, ${skipped} worktree(s) not checked this session.`);
  if (kept.length > 0) {
    console.log(`Worktree cleanup: kept ${kept.length} merged-PR worktree(s): ${kept.join(', ')}.`);
  }
}

if (require.main === module) {
  try {
    main();
  } catch {
    // Housekeeping must never block or error a session start.
  }
}

module.exports = { isRegenerablePath, isPlainDirectory, shouldRemove, hasIrreplaceableIgnored, isManagedLocation, SIBLING_WORKTREE_PATTERN };
