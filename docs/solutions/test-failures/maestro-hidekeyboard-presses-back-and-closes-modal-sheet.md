---
title: "Maestro hideKeyboard presses Back on Android and can close an in-app modal sheet"
date: 2026-12-28
last_updated: 2026-12-29
category: docs/solutions/test-failures
module: maestro-flows
problem_type: test_failure
component: testing_framework
severity: medium
symptoms:
  - "An assertion right after hideKeyboard fails at a different step on each attempt"
  - "The failure screenshot shows the screen behind the modal sheet: the sheet has closed"
root_cause: logic_error
resolution_type: test_fix
tags: [maestro, android, hidekeyboard, modal, flaky-test]
---

# Maestro hideKeyboard can close the modal sheet under test

## Problem
`maestro-flows/visual/typed-names-system-category-and-emoji.yaml` typed into an input inside a modal sheet, ran `hideKeyboard`, then asserted a hint in the sheet. In CI both attempts failed, once at the category step and once at the theme step, with the sheet gone.

## Root cause
`hideKeyboard` on Android acts as Back. The likely sequence is that the keyboard was not up at that instant, so Back dismissed the sheet. The screenshots and the passing fix support this; it was not isolated in a controlled run.

## Solution
```yaml
- inputText: "Padelcategory🎾"
- pressKey: Enter   # was: - hideKeyboard
```
Safe here because no name input has an `onSubmitEditing` handler, so Enter only blurs it. Check that before reusing this: on an input that submits on Enter it would submit the form. The committed flow passed one CI run, so long-term stability is not yet shown.

Simply removing the step was not enough: in local runs the sheet was sometimes left off screen behind the keyboard after typing. Whether real users can hit that is unverified.

## Prevention
Inside a modal or bottom sheet, do not use `hideKeyboard`. When a Maestro assertion fails, open the CI screenshot artifact (`maestro-debug-output-<shard>`) before changing the app.

## A visual baseline can record the broken state
`maestro-flows/visual/manage-labels-rename-modal-screen.yaml` runs `hideKeyboard` right before `assertScreenshot`, and its committed baseline shows the label list with no rename modal. The likely reading is that Back closed the modal when the baseline was captured. The earlier `assertVisible` steps still pass, so the flow stays green while not testing the modal at all.

On PR #232 the modal stayed open, the screenshot failed the baseline (14.7% reported), and a rerun passed. Not reproduced in a controlled run. The flow and baseline are not yet fixed.

When fixing: replace `hideKeyboard` as above, check the submit behaviour of that input first, and recapture the baseline. Open every new baseline image and confirm it shows the thing the flow is named after.
