---
title: "Upgrade the app from Expo SDK 54 to SDK 58"
date: 2026-12-31
type: chore
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Upgrade the app from Expo SDK 54 to SDK 58

## Goal Capsule

- **Objective:** users run the same app, with no lost features or changed screens, on a supported React Native version.
- **Means:** one direct jump from SDK 54 (React Native 0.81) to SDK 58 (React Native 0.88) (KTD1).
- **Stop conditions:** stop and ask if a native library has no SDK 58 version, if the release APK crashes for a reason not fixed within the upgrade's scope, or if a user-visible behaviour has to change.
- **Who ships:** implementation lands in `staging`; the test manager approves; the owner releases to `master`.

## Product Contract

### Problem Frame

React Native 0.81 is past end of life. SDK 55, 56 and 57 ship React Native versions that are also past end of life, so only SDK 58 reaches a supported one.

### Requirements

- R1. The app runs on SDK 58 with all current features.
- R2. No installed SDK 54 app ever receives an SDK 58 over-the-air update.
- R3. Users can be returned to the SDK 54 app if the release fails.
- R4. Android release builds are verified, not only Expo Go or web.

### Scope Boundaries

Out of scope: redesigns, new features, Prisma or other backend upgrades, and iOS device verification.

## Planning Contract

### Key Technical Decisions

- KTD1. Jump directly from 54 to 58. `session-settled: user-directed`, over one SDK at a time. Trade-off: Expo recommends one at a time; with a direct jump a failure does not say which SDK caused it. U1 reduces this with a throwaway copy before any real change.
- KTD2. Bump `version` in `frontend/app.config.js` to `2.0.0` in the same commit as the SDK change. `runtimeVersion.policy` is `appVersion`, so keeping `1.0.0` would send SDK 58 JavaScript to SDK 54 binaries (R2).
- KTD3. Release as a new APK, not an over-the-air update. Keep the last SDK 54 APK link and update ID for rollback (R3).
- KTD4. Keep Node 24. Make sure the pinned `24.24.0` satisfies SDK 58's minimum (24.3 or later, from a summary of the changelog).

### What changes between 54 and 58

| SDK | Change | Effect here |
|---|---|---|
| 55 | Legacy architecture removed; `newArchEnabled` and `edgeToEdgeEnabled` removed from app config | New architecture is already on. Remove both keys |
| 55 | `eas update` requires `--environment` | Edit `.github/workflows/eas-build.yml` and `eas-staging.yml` |
| 56 | `globalThis.fetch` becomes `expo/fetch`; Hermes v1 default; update diffing on | App uses axios; check for direct `fetch` use |
| 57 | No breaking changes listed | None |
| 58 | Stricter React Native TypeScript types by default | Expect type errors |
| 58 | R8 minification on in Android release builds | Can crash release builds only; test the APK |
| 58 | `InteractionManager`, `Modal animated`, some `StatusBar` props removed | A search of `frontend/src` found none |

A throwaway SDK 58 copy (see `docs/solutions/developer-experience/testing-on-a-real-phone-against-a-local-backend.md`, PR #184) showed 5 type-only errors in three files and needed `expo install --fix` run twice. An earlier SDK 57 trial also removed `splash` from the config; configure it through the `expo-splash-screen` plugin so the splash screen stays.

### Sources and gaps

Expo changelogs for SDK 55 to 58 and the upgrade walkthrough, read on 2026-12-31. Parts of the SDK 55 and 58 pages were only summarised, and the SDK 54 notes and native upgrade helper were not read. Read the full SDK 58 page before starting U2.

### Risks

| Risk | Mitigation |
|---|---|
| R8 strips code a library needs | Test the release APK; add keep rules |
| Direct jump hides the cause of a failure | U1 first; bisect with an intermediate SDK only if stuck |
| Screens shift (edge-to-edge, keyboard) | Screenshot baselines and a phone check of keyboard and pickers |
| Free EAS build allowance runs out | Prove the build in CI before using EAS |

## Implementation Units

### U1. Rehearse in a throwaway copy
- **Goal:** list the real breakages before touching the branch.
- **Requirements:** R1
- **Files:** none committed.
- **Approach:** detached worktree of `staging`; `npx expo install expo@^58.0.0 --fix`, then `npx expo install --fix`; run `expo-doctor`, `tsc`, tests and an Android export.
- **Test scenarios:** Test expectation: none -- exploration only.
- **Verification:** a written list of errors and library versions.

### U2. Upgrade dependencies, config and version
- **Goal:** the project is on SDK 58.
- **Requirements:** R1, R2
- **Dependencies:** U1
- **Files:** `frontend/package.json`, `frontend/package-lock.json`, `frontend/app.config.js`, `frontend/src/__tests__/config/app.production.fixture.json`
- **Approach:** apply U1's steps; remove the dropped keys; move splash to its plugin; set version `2.0.0`. Keep react, react-native, screens, safe-area-context, async-storage and expo-updates at the versions Expo picks.
- **Test scenarios:** production config equals the updated fixture; staging config keeps its package ID, scheme and update settings; runtime version resolves to `2.0.0`.
- **Verification:** `expo-doctor` is clean or each warning is explained.

### U3. Fix types and tests
- **Goal:** type check and tests pass without weakening any test.
- **Requirements:** R1
- **Dependencies:** U2
- **Files:** the files U1 lists, `frontend/src/tests/setup.tsx`
- **Approach:** fix types properly, with no `any` and no opt-out of strict types. Update mocks only where the real API changed. Check `react-native-web` and `vitest` still work.
- **Test scenarios:** all existing frontend and regression tests pass; add one only for a behaviour change found.
- **Verification:** `tsc --noEmit`, vitest, Playwright and the principles check pass.

### U4. CI and release workflows
- **Goal:** CI builds and publishes on SDK 58.
- **Requirements:** R2, R4
- **Dependencies:** U2
- **Files:** `.github/workflows/eas-build.yml`, `.github/workflows/eas-staging.yml`, `.github/workflows/ci.yml`
- **Approach:** add `--environment` to `eas update`; check that the variables the app needs exist in the chosen EAS environment; adjust Java or Android build tooling only if the CI build requires it.
- **Test scenarios:** the Android CI build succeeds; a staging update reports runtime `2.0.0`.
- **Verification:** all four Android shards pass.

### U5. Verify the release build and refresh baselines
- **Goal:** the APK behaves as before.
- **Requirements:** R1, R4
- **Dependencies:** U3, U4
- **Files:** `maestro-flows/visual/*.png`, `maestro-flows/**/*.yaml`
- **Approach:** review every screenshot difference before accepting it as a new baseline. On a phone, check install over the old app, stored login, keyboard and pickers, dates, deep links, update check and splash.
- **Test scenarios:** every visual flow passes against reviewed baselines; a cold start of the release APK does not crash.
- **Verification:** the test manager approves the staging APK.

### U6. Release and rollback
- **Goal:** production is on SDK 58 with a way back.
- **Requirements:** R2, R3
- **Dependencies:** U5
- **Files:** `PROJECT_MEMORY/01-MASTER_STATE.md`
- **Approach:** record the current APK link and update ID; release by merge commit; send users the new APK. To roll back, reinstall a build of the previous code with a higher Android version code, or uninstall and install the old APK (stored login is lost).
- **Test scenarios:** an SDK 54 install does not receive the new update.
- **Verification:** the production APK logs in and adds an expense.

## Verification Contract

From `frontend/`: `npx expo-doctor`, `npx tsc --noEmit`, `npm test -- --run`, `npx expo export --platform android`. From the root: `npm run test:gate`, `npm run test:e2e`. In CI: the Android build and Maestro shards.

## Definition of Done

- R1 to R4 are met and the test manager has approved.
- No `any`, skipped test or unreviewed baseline was introduced.
- Failed experiments are removed from the diff.
- The release, rollback details and anything learned are recorded in `docs/solutions/`.
