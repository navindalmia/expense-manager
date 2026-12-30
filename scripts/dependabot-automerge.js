#!/usr/bin/env node
// Decides whether a Dependabot PR may auto-merge into staging, and enables it. Every doubt means "no".
//   env: REPO, BASE_REF, PR_NUMBER, HEAD_SHA, UPDATED_DEPENDENCIES (fetch-metadata JSON),
//        GH_TOKEN (read-only), AUTOMERGE_TOKEN (contents + pull-requests write)
'use strict';

const { execFileSync } = require('node:child_process');

const REQUIRED_CHECKS = [
  'backend-test', 'frontend-test', 'e2e-regression', 'regression-gate',
  'e2e-web', 'e2e-mobile', 'principles-check',
];
// Expo / React Native ecosystem and Prisma are always merged by hand.
const MANUAL_PACKAGES = /^(expo($|-)|@expo\/|react$|react-dom$|react-native|@react-native|@react-navigation\/|@types\/react|prisma$|@prisma\/)/;
const AUTO_TYPES = ['version-update:semver-patch', 'version-update:semver-minor'];
// github_actions is left out: it edits workflows that hold secrets.
const AUTO_ECOSYSTEM = 'npm_and_yarn';
// No CI job exercises these directories.
const UNTESTED_DIRS = ['/mcp-database-server'];
const DEPENDABOT = 'dependabot[bot]';

/** Returns the reasons this update must be merged by hand (empty = eligible). */
function ineligibleReasons(dependencies) {
  if (!Array.isArray(dependencies) || dependencies.length === 0) return ['no dependency metadata'];
  return dependencies.flatMap((d) => {
    const name = d?.dependencyName;
    if (!name) return ['dependency without a name'];
    const reasons = [];
    if (MANUAL_PACKAGES.test(name)) reasons.push(`${name} is always merged by hand`);
    if (!AUTO_TYPES.includes(d.updateType)) reasons.push(`${name}: update type ${d.updateType || 'unknown'}`);
    // Under 0.x a "minor" bump may break.
    if (d.updateType === AUTO_TYPES[1] && /^v?0\./.test(d.prevVersion || '')) reasons.push(`${name}: minor bump of a 0.x version`);
    if (d.packageEcosystem !== AUTO_ECOSYSTEM) reasons.push(`${name}: ecosystem ${d.packageEcosystem || 'unknown'}`);
    const dir = `/${String(d.directory || '').replace(/^\/+|\/+$/g, '')}`;
    if (UNTESTED_DIRS.includes(dir)) reasons.push(`${name}: ${dir} has no CI coverage`);
    return reasons;
  });
}

/** Required status check names from branch protection plus rulesets. */
function requiredContexts(branch, rules) {
  const protection = branch?.protection;
  const checks = protection?.required_status_checks;
  const fromProtection = protection?.enabled && checks?.enforcement_level !== 'off' ? checks?.contexts || [] : [];
  const fromRules = (rules || [])
    .filter((r) => r.type === 'required_status_checks')
    .flatMap((r) => (r.parameters?.required_status_checks || []).map((c) => c.context));
  return new Set([...fromProtection, ...fromRules]);
}

function missingChecks(branch, rules) {
  const present = requiredContexts(branch, rules);
  return REQUIRED_CHECKS.filter((c) => !present.has(c));
}

function runGh(args, token) {
  return execFileSync('gh', args, { encoding: 'utf8', env: { ...process.env, GH_TOKEN: token } });
}

/** Returns { merged: boolean, message }. Throws when an eligible PR cannot be handled safely. */
function main(env, gh = runGh) {
  const { REPO, BASE_REF, PR_NUMBER, HEAD_SHA, GH_TOKEN, AUTOMERGE_TOKEN } = env;
  if (BASE_REF !== 'staging') throw new Error(`base branch is ${BASE_REF}, not staging`);
  if (!REPO || !/^\d+$/.test(PR_NUMBER || '') || !HEAD_SHA) throw new Error('missing PR context');
  const read = (path) => JSON.parse(gh(['api', path], GH_TOKEN));
  const prArgs = ['pr', 'merge', PR_NUMBER, '--repo', REPO];

  const reasons = ineligibleReasons(JSON.parse(env.UPDATED_DEPENDENCIES || 'null'));
  const commits = read(`repos/${REPO}/pulls/${PR_NUMBER}/commits?per_page=100`);
  if (commits.length === 0 || commits.length >= 100 || commits.some((c) => c.author?.login !== DEPENDABOT)) {
    reasons.push('PR has commits that are not from Dependabot');
  }
  if (reasons.length) {
    // A rebase can turn an eligible PR into an ineligible one: withdraw any earlier auto-merge.
    if (AUTOMERGE_TOKEN) {
      try {
        gh([...prArgs, '--disable-auto'], AUTOMERGE_TOKEN);
      } catch (error) {
        process.stdout.write(`::warning::could not disable auto-merge, check the PR: ${error.message}\n`);
      }
    }
    return { merged: false, message: `Manual merge needed: ${reasons.join('; ')}` };
  }

  const missing = missingChecks(read(`repos/${REPO}/branches/staging`), read(`repos/${REPO}/rules/branches/staging`));
  if (missing.length) throw new Error(`staging does not require these checks: ${missing.join(', ')}`);
  if (!AUTOMERGE_TOKEN) throw new Error('Dependabot secret DEPENDABOT_AUTOMERGE_TOKEN is not set');
  gh([...prArgs, '--auto', '--squash', '--match-head-commit', HEAD_SHA], AUTOMERGE_TOKEN);
  return { merged: true, message: 'Auto-merge enabled' };
}

if (require.main === module) {
  try {
    process.stdout.write(`${main(process.env).message}\n`);
  } catch (error) {
    process.stderr.write(`::error::Not auto-merging: ${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { main, ineligibleReasons, missingChecks, REQUIRED_CHECKS };
