---
title: "e2e-mobile shard fails with 'maestro-result.txt not found' because the APK artifact expired"
date: 2026-12-26
category: build-errors
module: ci-e2e-mobile
problem_type: build_error
component: tooling
symptoms:
  - "e2e-mobile-shard (N/4) fails again after 'Re-run failed jobs' on a docs-only PR"
  - "log line: maestro-result.txt not found - the build/Maestro step did not complete (crashed or was cancelled before writing its result), not a teardown hang. Failing the job."
  - "step 'Download prebuilt debug APK' fails in about 1s with: Artifact not found for name: e2e-debug-apk"
  - "rerun API returns HTTP 403: Unable to retry this workflow run because it was created over a month ago"
root_cause: config_error
resolution_type: workflow_improvement
severity: medium
tags: [ci, github-actions, artifacts, retention, rerun, maestro, e2e-mobile-shard]
---

# e2e-mobile shard fails with "maestro-result.txt not found" because the APK artifact expired

## Problem

On docs-only PRs #208 and #212, `e2e-mobile-shard (3/4)` failed even after re-running failed jobs. The final log line (`maestro-result.txt not found ...`) suggested an emulator flake. It is only a downstream symptom.

## Root cause

The shard's `Download prebuilt debug APK` step (`actions/download-artifact@v4`) failed with `Artifact not found for name: e2e-debug-apk`. The Maestro steps were then skipped, so `maestro-result.txt` was never written and the guard step reported that. `Re-run failed jobs` (`gh api -X POST repos/<owner>/<repo>/actions/runs/<id>/rerun-failed-jobs`) does not rebuild the APK; it reuses the old build job's artifact. The runs were 2 weeks old, past the artifact's `retention-days` (`Upload debug APK` step in `.github/workflows/ci.yml`; 3 days when this was written), and `gh api repos/<owner>/<repo>/actions/runs/<id>/artifacts` returned `total_count: 0`. Very old runs cannot be re-run at all (HTTP 403, seen on PR #161).

## Fix

Push an empty commit so a full fresh run rebuilds the APK:

```
git commit --allow-empty -m 'chore: re-trigger CI (previous run artifact expired)'
git push
```

Verified green on #161, #193, #208, #212. Do not use `rerun-failed-jobs` on a run older than the APK retention.

A same-day run CAN be re-run for a genuine flake. After the #193 staging merge, shard 1/4 failed with `io.grpc.StatusRuntimeException: UNAVAILABLE` / `Command failed (tcp:<port>): closed` (Maestro driver unreachable at the first flow, zero steps run); `rerun-failed-jobs` on that same-day run passed.

## Diagnosis checklist

1. Open the shard's earlier steps, not the final guard message: did `Download prebuilt debug APK` fail?
2. Compare the run's created date to the `e2e-debug-apk` `retention-days`.
3. Expired: empty commit. Fresh run with gRPC UNAVAILABLE and no flow steps: re-run failed jobs.

## Not implemented (ideas)

- Make the download step fail with a clear message ("APK artifact expired, re-run the whole workflow").
- Raise `retention-days` for `e2e-debug-apk`.
- Teach the Maestro retry classifier to retry when a flow fails with no steps executed and the log has `UNAVAILABLE` or `Command failed (tcp:`.

Related: `docs/solutions/build-errors/e2e-mobile-ci-hang-and-cascading-fixes.md`.
