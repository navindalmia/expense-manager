---
title: "A test or early request gets a raw translation key because i18next loads files asynchronously"
date: 2026-12-31
category: test-failures
module: backend/src/utils/i18n
problem_type: test_failure
component: testing_framework
symptoms:
  - "Expected the English message, received the key RATE_LIMIT.API_EXCEEDED"
  - "Status and error code are correct; only the translated message is wrong"
  - "Passes on the pull request run and fails on the branch run"
root_cause: async_timing
resolution_type: code_fix
severity: medium
tags: [i18next, i18next-fs-backend, flaky-test, startup, translations]
---

# i18next async init returns raw keys

## Problem
`backend/src/utils/i18n.ts` started `init()` with the file-system backend and nothing waited for it. `t()` returns the key until the files are read, so the first test in a suite, or a request just after `server.listen`, could get the raw key.

## Why it was easy to misread
It showed up on the first `staging` run after the Node 24 change (run 52949589752), which pointed at Node. The same change had passed on the pull request. Three suites were exposed (`issue-233`, `appHardening`, `issue-234`), but usually only lost the race occasionally.

## Solution
`initAsync: false` in the init options (PR #241). Waiting inside the failing test would have turned CI green and left the server's startup window open.

## Reproduce a suspected race
Delay only the translation reads and pass the file with `--setupFiles`:

```js
const fs = require('fs'); const real = fs.readFile;
fs.readFile = (f, ...a) => String(f).endsWith('translation.json')
  ? setTimeout(() => real.call(fs, f, ...a), 3000) : real.call(fs, f, ...a);
```

## Prevention
`backend/src/__tests__/regression/issue-233-translations-loaded-at-startup.test.ts` calls `t()` immediately after import. For other load-at-startup resources, check that something waits for them before `listen`.
