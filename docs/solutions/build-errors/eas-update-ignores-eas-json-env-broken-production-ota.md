---
title: "Production OTA crashed at startup because `eas update` ignores eas.json build env"
date: 2027-01-01
category: docs/solutions/build-errors
module: frontend (Expo), .github/workflows
problem_type: build_error
component: tooling
symptoms:
  - "Published OTA bundle throws `[http/base] EXPO_PUBLIC_API_BASE_URL is not defined` at startup"
  - "The APK from the same commit works, and installed apps keep running their embedded bundle, so nothing looks wrong"
root_cause: config_error
resolution_type: config_change
severity: high
tags: [eas-update, ota, expo-updates, env-vars, ci, silent-failure]
---

# Production OTA crashed at startup because `eas update` ignores eas.json build env

## Status

Fixed on `staging` in PR #257. **Production is still affected until `staging` is released to `master`**: `master` still has the old `eas-build.yml`, so a qualifying push there publishes another bundle without the URL.

## Problem

`frontend/eas.json` sets `EXPO_PUBLIC_API_BASE_URL` under `build.preview.env`. `eas build` applies that block. `eas update` does not: it bundles on the CI runner with whatever is in that shell and the project's `.env` files.

The production workflow's `update` job ran `eas update --branch preview` with no URL set. `EXPO_PUBLIC_*` values are inlined at bundle time, and `frontend/src/api/http/httpBase.ts` throws at import when the value is empty, so the published bundle could not start.

The publish step itself succeeded. `expo-updates` fell back to the build embedded in the APK, which hid the failure: the app opened and worked, but OTA fixes never took effect.

## Solution

Production and staging now share `.github/workflows/eas-publish.yml`, which:

1. Resolves the URL (production reads `build.preview.env` through `scripts/eas-bundle-check.js url`; staging passes `vars.STAGING_API_URL`).
2. Runs `npx expo export ... --clear` with `EXPO_PUBLIC_API_BASE_URL` set.
3. Runs `scripts/eas-bundle-check.js verify`, which fails unless both the Android and iOS bundles contain the URL.
4. Uploads those exact files with `eas update --skip-bundler --input-dir dist`.

`frontend/src/__tests__/regression/issue-257-prod-ota-missing-api-url.test.ts` fails if a workflow publishes without the verified export, or if the check is made conditional.

## Why tests missed it

- Unit tests supply their own environment. `httpBase.test.ts` even covers the throw, which proves the guard works, not that the publisher provides the value.
- `appConfig.test.ts` checks the URLs in `eas.json`. The config was correct; the OTA path never read it.
- The checks in the publish job (`tsc`, unit tests) run on source, not on the exported bundle. Exporting does not execute the code, so a missing variable is not an export error.
- Manual testing of the APK exercised the build path, which did get the URL.

## Prevention

- Treat `eas build` and `eas update` as two separate build systems. Give every `EXPO_PUBLIC_*` variable to both.
- Check the artifact being shipped, not the config meant to produce it. The bundle check covers only the API URL: a new required variable needs its own check.
- One shared publish path for all environments. Staging passed the URL and production did not, in two separate workflow files.
- After a publish, confirm on a device that the new update actually launched (for example the About screen's release label). A working app is not evidence, because of the embedded fallback.
