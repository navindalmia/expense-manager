#!/usr/bin/env node
// Guards an OTA publish: the bundle about to be uploaded must contain the API URL.
//   node scripts/eas-bundle-check.js url <eas.json> <profile>   prints build.<profile>.env URL
//   node scripts/eas-bundle-check.js verify <dist-dir> <url>    fails unless every native bundle has it
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const PLATFORMS = ['android', 'ios'];

function profileApiUrl(easJson, profile) {
  const url = easJson?.build?.[profile]?.env?.EXPO_PUBLIC_API_BASE_URL;
  if (!url) throw new Error(`eas.json build.${profile}.env.EXPO_PUBLIC_API_BASE_URL is empty`);
  return url;
}

// Reads the bundles `eas update --skip-bundler` will upload, as listed in the export's metadata.json.
function verifyBundles(distDir, url) {
  if (!url) return ['expected API URL is empty'];
  const metadata = JSON.parse(fs.readFileSync(path.join(distDir, 'metadata.json'), 'utf8'));
  return PLATFORMS.flatMap((platform) => {
    const bundle = metadata.fileMetadata?.[platform]?.bundle;
    if (!bundle) return [`no ${platform} bundle in the export`];
    // Byte search: Hermes bytecode keeps ASCII string literals as plain bytes.
    const found = fs.readFileSync(path.join(distDir, bundle)).includes(url);
    return found ? [] : [`${platform} bundle does not contain ${url}`];
  });
}

if (require.main === module) {
  const [command, target, value] = process.argv.slice(2);
  try {
    if (command === 'url') {
      process.stdout.write(`${profileApiUrl(JSON.parse(fs.readFileSync(target, 'utf8')), value)}\n`);
    } else if (command === 'verify') {
      const problems = verifyBundles(target, value);
      problems.forEach((p) => process.stderr.write(`::error::${p}\n`));
      if (problems.length) process.exit(1);
      process.stdout.write(`API URL found in ${PLATFORMS.join(' and ')} bundles\n`);
    } else {
      throw new Error(`unknown command: ${command}`);
    }
  } catch (error) {
    process.stderr.write(`::error::${error.message}\n`);
    process.exit(1);
  }
}

module.exports = { profileApiUrl, verifyBundles };
