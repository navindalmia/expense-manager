#!/usr/bin/env node
// Fails when a Node.js or PostgreSQL version declared in the repo is within 6 months of end of life
// (dates from endoflife.date). Anything unreadable or unknown also fails.
//   node scripts/runtime-eol.js [repo-root]
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const WARN_MONTHS = 6;
const API = 'https://endoflife.date/api/v1/products';

// [file, product, pattern whose group 1 is the major version]. Missing files are skipped.
const SOURCES = [
  ['.nvmrc', 'nodejs', /^v?(\d+)/gm],
  ['frontend/eas.json', 'nodejs', /"node"\s*:\s*"v?(\d+)/g],
  ['package.json', 'nodejs', /"node"\s*:\s*"[\^~>=v\s]*(\d+)/g],
  ['backend/package.json', 'nodejs', /"node"\s*:\s*"[\^~>=v\s]*(\d+)/g],
  ['frontend/package.json', 'nodejs', /"node"\s*:\s*"[\^~>=v\s]*(\d+)/g],
  ['mcp-database-server/package.json', 'nodejs', /"node"\s*:\s*"[\^~>=v\s]*(\d+)/g],
  ['.devcontainer/docker-compose.dev.yml', 'nodejs', /^\s*image:\s*["']?node:(\d+)/gm],
  ['render.yaml', 'nodejs', /NODE_VERSION\s*\n\s*value:\s*["']?v?(\d+)/g],
  ['render.yaml', 'postgresql', /postgresMajorVersion:\s*["']?(\d+)/g],
  ['docker-compose.yml', 'postgresql', /^\s*image:\s*["']?postgres:(\d+)/gm],
];
const WORKFLOW_PATTERNS = [
  ['nodejs', /^\s*node-version:\s*["']?v?(\d+)/gm],
  ['postgresql', /^\s*image:\s*["']?postgres:(\d+)/gm],
];

/** @returns {{product: string, version: string, file: string}[]} */
function declaredVersions(root) {
  const sources = [...SOURCES];
  const workflows = path.join(root, '.github', 'workflows');
  if (fs.existsSync(workflows)) {
    for (const name of fs.readdirSync(workflows).filter((n) => /\.ya?ml$/.test(n))) {
      for (const [product, pattern] of WORKFLOW_PATTERNS) sources.push([`.github/workflows/${name}`, product, pattern]);
    }
  }
  return sources.flatMap(([file, product, pattern]) => {
    const full = path.join(root, file);
    if (!fs.existsSync(full)) return [];
    return [...fs.readFileSync(full, 'utf8').matchAll(pattern)].map((m) => ({ product, version: m[1], file }));
  });
}

function addMonths(date, months) {
  const result = new Date(date);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result;
}

/** @param {Record<string, {name: string, eolFrom: string|null}[]>} releases per product */
function findProblems(declared, releases, today) {
  const problems = [];
  for (const product of ['nodejs', 'postgresql']) {
    if (!declared.some((d) => d.product === product)) problems.push(`no ${product} version found in the repo`);
  }
  const limit = addMonths(today, WARN_MONTHS);
  for (const { product, version, file } of declared) {
    const eol = releases[product]?.find((r) => r.name === version)?.eolFrom;
    if (!eol) problems.push(`${file}: ${product} ${version} has no known end-of-life date`);
    else if (new Date(eol) <= limit) problems.push(`${file}: ${product} ${version} reaches end of life on ${eol}`);
  }
  return problems;
}

async function fetchReleases(product) {
  const response = await fetch(`${API}/${product}/`, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`endoflife.date returned ${response.status} for ${product}`);
  return (await response.json()).result.releases;
}

async function main(root) {
  const releases = { nodejs: await fetchReleases('nodejs'), postgresql: await fetchReleases('postgresql') };
  const declared = declaredVersions(root);
  declared.forEach((d) => process.stdout.write(`${d.product} ${d.version} (${d.file})\n`));
  return findProblems(declared, releases, new Date());
}

if (require.main === module) {
  main(process.argv[2] || '.').then((problems) => {
    problems.forEach((p) => process.stderr.write(`::error::${p}\n`));
    process.exit(problems.length ? 1 : 0);
  }).catch((error) => {
    process.stderr.write(`::error::${error.message}\n`);
    process.exit(1);
  });
}

module.exports = { declaredVersions, findProblems };
