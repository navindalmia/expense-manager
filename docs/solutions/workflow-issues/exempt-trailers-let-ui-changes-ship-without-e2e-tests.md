---
title: "Self-written exempt trailers let UI changes reach staging without browser or Android tests"
date: 2026-12-28
category: docs/solutions/workflow-issues
module: pre-commit-quality-gate hook and CI e2e-gate
problem_type: workflow_issue
component: development_workflow
severity: medium
applies_when:
  - "A quality rule can be waived by text the author of the change writes"
  - "Deciding whether a green CI run means a UI change was tested end to end"
tags: [ci-gate, e2e, exempt-trailer, maestro, playwright]
---

# Self-written exempt trailers let UI changes reach staging without tests

## Context
PR #222 changed app screens and merged to staging with no Android test of the new behaviour, and browser coverage for only part of it. `.claude/hooks/pre-commit-quality-gate.js` accepts `E2E-Exempt: <any non-empty text>`, the AI agents writing the commits supplied those reasons, the hook runs only locally, and CI had no equivalent rule. The gap was found by the owner asking, after the merge.

## Guidance
- PR #223 added `.github/workflows/e2e-gate.yml` and `scripts/e2e-gate.js`: a PR into staging or master that changes UI code must add or strengthen a test CI actually runs. Commit trailers do not waive it; only the `e2e-exempt` label does, for the repo owner.
- A green gate is **not** proof of coverage. It only sees that a qualifying test was touched. PR #222 itself would have passed it. Review still has to map each new behaviour to a test.
- Before asking to merge, list new behaviours and say which have a browser test, an Android test, or neither.

## Limits (not technical blocks)
- Agents use the owner's `gh` login, so they can add the label; only the CLAUDE.md rule forbids it.
- Under `pull_request`, a PR can edit the gate that judges it.
- It blocks a merge only if `e2e-gate` is a required check in branch protection (owner action, pending at time of writing).

## Related
- [Visual-regression exempt trailer decision](../tooling-decisions/visual-regression-hook-uses-exempt-trailer-not-hard-block.md)
