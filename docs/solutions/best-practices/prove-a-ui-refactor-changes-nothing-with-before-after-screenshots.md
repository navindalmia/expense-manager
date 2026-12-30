---
title: "Prove a UI refactor changes nothing: compare before and after screenshots on the same data"
date: 2026-12-30
category: best-practices
module: frontend/src
problem_type: best_practice
component: development_workflow
severity: medium
applies_when:
  - "splitting a large screen or modal into hooks and subcomponents"
  - "moving hardcoded JSX text into an i18n string table"
  - "adding an exemption comment inside JSX"
tags: [refactor, screenshots, visual-parity, i18n, react-native, jsx, playwright]
---

# Prove a UI refactor changes nothing

## Context
Seven large screens and components were split to satisfy `scripts/principles-check.js`, with the requirement that users see no change. Unit and browser tests passed, which does not show that the screens look the same.

## Guidance
1. Start Expo web on the old tree, screenshot every affected view, then do the same on the new tree. Use the same backend, database and user, and do not create data between the two runs.
2. Compare the PNG files byte for byte. For any that differ, open them side by side and measure the differing pixels and their bounding box.
3. Check that every view was actually captured. A step whose selector fails is silently missing from the comparison.

A few dozen to a few hundred pixels inside one line of text can come from text that was several pieces becoming one string (anti-aliasing only).

## What the text moves got wrong
- **A new French table is a visible change.** Moving an English-only literal into an EN/FR table picked by device locale shows French to French devices that saw English before. The same-data screenshots ran in the default locale and did not catch this; code review did. Keep such strings English-only until French is asked for, and pin it with `e2e/regression/issue-236-french-locale-keeps-english-text.spec.ts` (pending merge to master).
- **A JSX comment after an element on the same line can crash native.** `<Row /> {/* note */}` leaves a `" "` text node inside the parent `View`, which React Native rejects. Put the comment on its own line. The unit-test mock exposes it as a text child node: see `frontend/src/__tests__/deviceDiagnosticsNoStrayText.test.tsx`.

## Limits
Web screenshots do not cover Android layout, keyboard behaviour or native dialogs. A phone check or the Maestro visual baselines still do.
