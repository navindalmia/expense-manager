---
title: "Login lockout re-locked after expiry, and the per-IP limiter counted successes and trusted forged client IPs"
date: 2026-12-27
category: security-issues
module: backend/src/services/loginLockoutService.ts
problem_type: security_issue
component: authentication
severity: high
applies_when:
  - "a lockout counter is read, incremented and written in separate steps"
  - "a rate limiter keys on a client IP behind one or more reverse proxies"
  - "testers on one shared network report being locked out while logging in successfully"
symptoms:
  - "one typo after a lock expired locked the account again immediately (stale counter)"
  - "a login limiter burned its budget on successful logins from a shared IP"
  - "parallel failed logins all passed the limiter before the first 401 was recorded"
tags: [lockout, rate-limit, client-ip, trust-proxy, atomic-update, issue-116]
---

# Login lockout re-locked after expiry, and the per-IP limiter counted successes and trusted forged client IPs

## Problem
Issue #116. Two independent defects made login unusable for testers:
1. `failedLoginAttempts` was not restarted when `lockedUntil` had passed, so the first wrong password after a lock expired produced attempt 6 and an instant re-lock. The count-then-lock logic was also read-modify-write, so concurrent failures could lose increments.
2. The per-IP login limiter counted every request (successes included) and keyed on a raw `X-Forwarded-For` / `req.ip`.

## Solution
- `recordFailedLogin` is one `UPDATE ... RETURNING` (Postgres): an expired lock restarts the counter at 1, the lock is set in the same statement when the threshold is reached, and attempts made while locked neither count nor extend the lock. The 429 reports minutes remaining (i18n plural keys EN/FR).
- The limiter counts only responses that end in 401 (and aborted connections), reserves an in-flight slot so a parallel burst cannot all pass before the first 401 is recorded, and returns a translated 429 with `Retry-After`. The lockout 429 is deliberately not counted.
- Client IP comes only from Express `req.ip` with `TRUST_PROXY` hops (validated 0-10, entries a client prepends are ignored); `CLIENT_IP_SOURCE=cf-connecting-ip` is an explicit opt-in that is safe only if the origin accepts traffic solely from Cloudflare.

## What to remember
- A fake that re-implements SQL in JS cannot prove the SQL. Keep the opt-in real-Postgres test (`loginLockout.db.test.ts`) in CI (it now runs in the `e2e-regression` job).
- `TRUST_PROXY` must equal the real proxy hop count: too low shares one bucket among all users, too high lets a client choose its bucket. Measure with the client-IP diagnostics middleware; do not guess.
- Known residual risks (not fixed here): the lock check and bcrypt compare are not atomic, so parallel guesses from rotating IPs can exceed 5 per account before the lock lands; IPv6 keys use the full address (a /64 can mint buckets); the distinct 429 ACCOUNT_LOCKED reveals that an email exists.
