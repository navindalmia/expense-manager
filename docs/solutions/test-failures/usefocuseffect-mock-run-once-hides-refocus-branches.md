---
title: A useFocusEffect mock that only runs on mount hides the refocus branches
date: 2026-12-29
category: test-failures
module: frontend/src/components/ManageMasterDataScreen.tsx
problem_type: test_failure
component: testing_framework
symptoms:
  - "Screen tests pass while the silent-refresh and failed-refresh branches never run"
  - "A second load on screen focus is never asserted"
root_cause: test_isolation
resolution_type: test_fix
severity: medium
tags: [vitest, react-navigation, useFocusEffect, mocking, refocus]
---

# A useFocusEffect mock that only runs on mount hides the refocus branches

## Problem
`jest`/`vitest` screen tests often mock `useFocusEffect` as `(cb) => React.useEffect(cb, [cb])`.
With a stable callback this runs once, so a screen that behaves differently on a later focus
(no spinner, keep the old rows if the reload fails) has those branches untested while the suite
is green. The code review of PR #226 found this; a retry-button test did not cover it, because
it runs before any load has succeeded.

## Solution
Keep a handle on the callback so a test can focus the screen again:

```ts
let refocus: () => void = () => undefined;

vi.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => {
    refocus = cb;
    React.useEffect(cb, [cb]);
  },
}));
```

Then, after the first load has rendered: `await act(async () => refocus())`, with the next load
pending (rows stay, no loading text) or rejected (rows stay, no error state).
See `frontend/src/components/__tests__/ManageMasterDataScreen.test.tsx`.

## Prevention
When a screen reloads on focus, require one test that invokes focus a second time.
`ManageCategoriesScreen.test.tsx` still uses the run-once mock; the refocus behaviour is covered
at the shared component.
