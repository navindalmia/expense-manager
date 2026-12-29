# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Full-stack expense management app: Express/TypeScript backend + React Native (Expo) frontend. Two independent workspaces under one git repo — not a monorepo with shared packages.

## Commands

### Root (run both services)
```powershell
npm start                  # Start backend (ts-node-dev) + frontend (Expo) concurrently
```

### Backend (`cd backend`)
```powershell
npm run dev                # Dev server with hot reload
npm test                   # Jest unit tests
npm run test:watch         # Jest watch mode
npm run test:coverage      # Coverage report
npx tsc --noEmit           # TypeScript check (run before any commit)
npm run generate           # Regenerate Prisma client after schema changes
npm run migrate            # Run pending Prisma migrations
npm run seed               # Seed database with test data
```

### Frontend (`cd frontend`)
```powershell
npm start                  # Expo start (web/mobile)
npm run android            # Android emulator
npm run ios                # iOS simulator
npm test -- --run          # Vitest single run
npm run test:ui            # Interactive Vitest UI
npm run test:coverage      # Coverage report
```

### E2E (root)
```powershell
npm run test:e2e           # Playwright tests
npm run test:e2e:ui        # Playwright UI mode
npm run test:e2e:debug     # Playwright debug mode
```

### Server restart (no permission needed)
```powershell
taskkill /F /IM node.exe   # Kill all Node processes
# Then restart backend and frontend
```

## Architecture

### Backend: `backend/src/`
```
controllers/   → HTTP handlers: validate input via Zod, call services, return responses
services/      → Business logic, DB queries via Prisma, email sending
routes/        → Express route registration
schemas/       → Zod validation schemas (used at controller boundary)
middlewares/   → Auth JWT verification, global error handler, i18n middleware
errors/        → AppError class: throw new AppError(message, statusCode, 'ERROR_KEY')
lib/           → Prisma client singleton, logger, utilities
locales/       → i18n translation files (en/, fr/) — all error messages use keys
__tests__/     → Unit tests mirroring src/ structure
```

Data flow: `Request → Route → Middleware (auth) → Controller (Zod validate) → Service (Prisma/email) → Response`

### Frontend: `frontend/src/`
```
screens/       → Screen-level components
components/    → Reusable UI components
services/      → API call functions (wrap axios)
api/           → Axios client setup (interceptors for JWT, 401 redirect)
context/       → AuthContext (JWT + user state), LanguageContext (EN/FR)
hooks/         → Custom hooks encapsulating logic
navigation/    → React Navigation stack config
__tests__/     → Vitest unit tests mirroring src/ structure
```

### Key cross-cutting concerns

**Authentication:** JWT stored in AsyncStorage → Axios interceptor reads it on every request → 401 auto-redirects to Login. Email verification uses DB tokens → deep link `expensemanager://verify-email?token=...` → `VerifyEmailScreen`.

**i18n:** Both backend and frontend support EN/FR. Backend errors throw `AppError` with an i18n key string, not a literal message. Never hardcode user-facing strings.

**Validation:** All request validation happens at the controller layer using Zod schemas from `schemas/`. Services assume valid input.

**Database:** PostgreSQL 17 via Docker (`docker-compose.yml`). Use Prisma transactions for any multi-step writes. Select only required fields to avoid N+1.

## Coding Rules

- **TypeScript strict mode** — no `any`, explicit annotations always
- **Error handling** — `throw new AppError('errors.someKey', 409, 'SOME_CODE')` not `new Error('...')`
- **Extract when a function does more than one thing, or its size interferes with understanding the file** — no fixed line count; judged on single-responsibility and readability
- **Tests with every code change** — tests in `__tests__/` mirroring the file being tested
- **Standards first** — before choosing any data type, column, format or convention, follow the relevant international standard and record it in the PR/plan.
  See `PROJECT_MEMORY/03-CODING_PATTERNS.md` § "Standards first: data types and conventions".
- **SOLID + DRY** — see `PROJECT_MEMORY/03-CODING_PATTERNS.md` and `PROJECT_MEMORY/05-QUALITY_STANDARDS.md`
- **Regression pack (cumulative)** — every fix adds one NEW `issue-<N>-<slug>.test.ts` under `backend/src/__tests__/regression/` or `frontend/src/__tests__/regression/` (plus optionally a `.spec.ts` under `e2e/regression/`). **The suites run in GitHub CI, not on the developer machine:** the `regression-gate` job (backend jest + frontend vitest regression suites, gate unit tests, static scan, PR/push-range fix-commit check) and the `e2e-regression` job (Playwright vs real Postgres + backend + Expo web). The repo owner must mark both as required checks in branch protection; until then they are advisory. Local git hooks (`npm run hooks:install`, also run by root `npm install` via `prepare`) are STATIC only and finish in well under a second with no npm/jest/vitest: `.githooks/commit-msg` blocks `fix...` commits that add no qualifying regression file (newly added, `issue-<N>-*.(test|spec).<ext>` under a backend/frontend regression dir, with a real test call and an assertion) unless a `Regression-Exempt: <reason>` trailer is present; deleting or weakening (fewer tests/assertions) a regression test also needs that trailer; `.githooks/pre-commit` rejects `.skip`/`.todo`/`.only`/`.fails` and undiscoverable files in regression dirs. Logic: `scripts/regression-gate.js` (tests: `npm run test:gate`); `npm run test:regression` runs the suites by hand. The `.claude/hooks/*` gates are Claude-only and separate: one qualifying regression file satisfies both, and exemptions are separate trailers (`Regression-Exempt:` here vs `Test-Exempt:`/`E2E-Exempt:` there). **The gate cannot prove a test is red-before-green or actually exercises the fix** — that is enforced by `/ce-code-review` and the PR description, not mechanically. Accepted gaps: message-only reword / `--allow-empty` fix commits pass locally (CI `pr` mode is the backstop), and `--no-verify` is only closed by CI plus branch protection.

## Code Review Standards (applies to `/ce-code-review`)

`/ce-code-review` must check the following before approving. Full detail with rationale in `PROJECT_MEMORY/05-QUALITY_STANDARDS.md` — this is the condensed version so it's in context without needing a separate file read.

**Security (OWASP Top 10:2025) — FAIL if any missing:**

CE's `security-reviewer` persona already hunts injection, auth/authz bypass, secrets-in-code-or-logs, SSRF, path traversal, and insecure deserialization generically at high confidence — these bullets are the gaps beyond that, plus things CE explicitly does *not* auto-flag as "generic hardening advice":
- Rate limiting on brute-forceable endpoints (login, password reset, OTP) — CE will not flag this on its own
- Passwords bcrypt-hashed, never reversible; generic error messages on auth failures (no user enumeration)
- **Supply chain (OWASP A03:2025):** new/updated dependencies audited (`npm audit`), no unpinned or unmaintained packages introduced
- **Security misconfiguration (OWASP A02:2025):** no debug/verbose mode, stack traces, or internal error detail reaching production responses
- **Exceptional conditions (OWASP A10:2025):** error/failure paths fail closed, not open (e.g. an auth check that errors must deny, not allow, access)

**Code quality — FAIL if any missing:**
- **Principles ratchet (deterministic, mandatory):** the project-standards reviewer MUST run `node scripts/principles-check.js --report --base <base>` (base = the PR base, e.g. `origin/staging`; add `--json <file>` for a machine-readable result) and treat EACH new violation it prints as a review finding quoting the rule id (P1-any, P2-raw-error, P2-apperror-literal, P3-console, P4-jsx-string, P5-route-auth/validation/ratelimit, P6-func-size/file-size, P7-duplication, P8-missing-test, BASELINE-RAISED; P9-unused-export is a warning). The check fails only on NEW violations (existing debt is frozen in `scripts/principles-baseline.json`), so any FAIL line is a real finding, never "pre-existing". A review that did not run it, or that dismisses a FAIL without a `// principles-exempt: <rule> <reason>` comment or `Principles-Exempt:` trailer, is incomplete. Detail: `docs/solutions/tooling-decisions/principles-ratchet-check.md`.
- SOLID followed, no DRY violations
- Functions extracted when they do more than one thing or their size interferes with understanding the file — judged on single-responsibility/readability, not a fixed line count
- No `any` types; explicit param/return types
- New/changed money, date or identifier fields that ignore the standards table in `PROJECT_MEMORY/03-CODING_PATTERNS.md` must be flagged
- Error handling: try-catch on async ops, `AppError` not raw `Error`, no silent failures

**Testing — FAIL if any missing:**
- Tests exist for new/changed code; happy path + error cases + edge cases covered
- No hardcoded delays/sleeps; tests independent of execution order; descriptive names (`should X when Y`, not `test create`)
- Specific untested branches that matter (new error paths, lifecycle guards, early returns) — not aggregate coverage percentages
- **User-facing/UI changes have real E2E coverage** (a Maestro flow, or an integration test against a real running backend+DB) — mocked unit/component tests alone don't prove a user-facing feature works end-to-end
- **Every UI-visible bug fix pairs its functional regression test with a Maestro visual baseline** in `maestro-flows/visual/` (a `.yaml` flow + committed `.png` baseline, same pattern as the existing screens there) — a functional/text assertion proves the bug can't recur logically, but only a pixel-diffed screenshot catches a future change that silently re-breaks the same UI visually (wrong color, missing element, broken layout) while the text-level assertions still pass. This is a standing part of the regression-pack workflow going forward, not a one-time backfill.
- **A PR that changes a screen's layout, spacing or visible elements refreshes that screen's visual baseline in the SAME PR** — take it from a CI-emulator screenshot (`gh run download <run> -n maestro-debug-output-N`, copy `step-NNN-assertScreenshot.png` to `maestro-flows/visual/<flow>.png`), never by lowering the threshold or quarantining the flow. A `Visual-Regression-Exempt` trailer on a layout change means the baseline is knowingly left stale: the PR must name which baselines need a refresh (the recurring red shard is the cost).
- **Bug fixes show red-before-green evidence** — the regression test was confirmed failing against the pre-fix code before the fix, not just "tests pass now"; note explicitly if this step was skipped

**Verdict format:** ✅ APPROVED or ❌ FAILED with specific file:line evidence per failure — same as the old review template, still expected from `/ce-code-review`.

## Workflow (Compound Engineering) — MANDATORY, not optional guidance

This repo's development process is driven by the [Compound Engineering plugin](https://github.com/EveryInc/compound-engineering-plugin), not a hand-rolled phase system. These four stages are the required sequence for any non-trivial change — "non-trivial" means more than a one-line typo/config/rename fix. Skipping a stage is a process failure to disclose, not a shortcut to take silently:

1. `/ce-brainstorm` / `/ce-plan` — think before building. Required before starting implementation on anything with real scope ambiguity or architectural weight; a small, well-specified fix can skip straight to `/ce-work`, but say so rather than defaulting to skip.
2. `/ce-work` — implement (still must pass `npx tsc --noEmit` and ship tests with the code, per Coding Rules above)
3. `/ce-code-review` — the *real* skill, dispatched every time, even under time pressure or on a diff you've already manually tested. A self-review is never a substitute — it lacks the specialist reviewer roster (security, testing, maintainability, adversarial) the real skill runs. Three mechanical rules from this stage are now hard-enforced by `.claude/hooks/pre-commit-quality-gate.js` (real E2E coverage for UI changes, a regression test alongside `fix(...)`/`feat(...)` commits, and a visual-regression baseline alongside UI changes) — but the review *itself* still has to actually run; the hook only checks its narrowest, most mechanically-checkable outputs, not that the review happened.
4. `/ce-compound` — after solving anything non-trivial, capture the solution to `docs/solutions/` so future runs don't re-investigate it. This has been skipped in past sessions under momentum/time pressure (see `docs/solutions/` history) — treat "I just fixed something real" as the trigger to run it before moving on, not an optional cleanup step for later.

**CI E2E gate (`.github/workflows/e2e-gate.yml`, `scripts/e2e-gate.js`):** a PR into `staging` or `master` that changes UI code (non-test files: `.ts`/`.tsx` under `frontend/src/{screens,components,navigation,context,hooks}/`, any `.tsx` under `frontend/src/`, everything under `frontend/src/i18n/`, and `frontend/App.tsx`) fails unless it adds or changes a test CI actually runs (`e2e/regression/*.spec.ts`, `e2e/intelligence-layer.spec.ts`, or a non-quarantined `maestro-flows/visual/*.yaml`). The commit trailers described below do NOT waive it. The only exception is the `e2e-exempt` PR label, which is for the repo owner alone and waives the whole PR, including commits pushed after it was added. **Agents must never add that label, or alter this gate (script, workflow, tests), to get a PR through.**

**What's mechanically enforced vs. what still depends on judgment:** `npx tsc --noEmit` passing, real E2E coverage for UI-touching commits, a test alongside `fix(...)` or `feat(...)` commits, and a visual-regression (`assertScreenshot`) baseline alongside UI-touching commits are hard-blocked by pre-commit hooks (`.claude/hooks/pre-commit-gate.js`, `.claude/hooks/pre-commit-quality-gate.js`) — a commit violating these cannot land without an explicit `E2E-Exempt:`/`Test-Exempt:`/`Visual-Regression-Exempt:` trailer. The visual-regression rule is deliberately exempt-trailer-based rather than a hard requirement, since most dev environments (including cloud sandbox sessions) can't run the Android-emulator Maestro pipeline that baselines require — it forces a recorded decision, not a guaranteed baseline update. Whether `/ce-brainstorm`/`/ce-plan` happened, whether `/ce-code-review` was genuinely dispatched (not simulated; the pre-merge gate below only checks that a receipt for the PR head exists before Claude's own `gh pr merge`), and whether `/ce-compound` ran after a real fix are **not** detectable from a git diff and cannot be hooked the same way — these remain self-discipline, which is exactly why they're stated as mandatory here rather than left implicit.

**Pre-merge review gate.** `.claude/hooks/pre-merge-review-gate.js` (a Claude Code PreToolUse hook on Bash) blocks Claude's own `gh pr merge` until a real `/ce-code-review` run has left a receipt (`<scratch>/ce-code-review/<run>/metadata.json` with `head_sha` equal to the PR's current head and verdict `Ready to merge` or `Ready with fixes`; a new commit invalidates it). Any command that mentions `gh` and `merge` is allowed only as one plain `gh pr merge <number|PR URL|branch> [flags]` call; chained, quoted, nested or `--auto`/`--admin` forms are blocked with a message saying how to split them (commit/PR text that merely mentions both words must go through `-F <file>`). It fails closed when the head cannot be resolved. Honest limits: it is a guardrail against accidentally skipping the review, not a security boundary. The receipt is a plain file under `/tmp` that any same-user process can write, and the gate does not cover merges made by other tools, `git push` to a protected branch, the GitHub UI, or command names built indirectly (aliases, variables) that never spell `merge`.

`docs/solutions/` is the project's institutional memory (read by future `/ce-plan`, `/ce-ideate`, `/ce-debug`, `/ce-work` runs, and surfaced at session start by `.claude/hooks/session-start-recall.js` together with the latest memory handoff — grep it for the symptom before debugging or doing dev-environment work) — it lives in the repo, so it travels with the codebase across machines. `PROJECT_MEMORY/01-MASTER_STATE.md` is a separate, human-curated status summary — update it at feature boundaries, not continuously.

See `PROJECT_MEMORY/MIGRATIONS.md` for what this replaced and why.

**Markdown files that can be committed:** `CLAUDE.md`, `README.md`, `ROADMAP.md`, `PROJECT_MEMORY/*.md`, `docs/solutions/*.md`, source code, tests.

**Never commit:** `*_REVIEW*.md`, `*_PLAN*.md`, `SESSION_*.md`, `TEST_RESULTS*.md` — these are ephemeral working docs.

## Environment Variables

Backend (`.env` / `.env.local`):
```
DATABASE_URL              # PostgreSQL connection string
JWT_SECRET                # JWT signing key (REQUIRED, >= 32 chars; server refuses to start without it)
JWT_EXPIRES_IN            # e.g. "24h"
SENDGRID_API_KEY          # Production email (falls back to nodemailer in dev)
NODE_ENV                  # development | production
PORT                      # Default 4000
APP_FRONTEND_URL          # Base URL for email deep links
APP_SCHEME                # Deep link scheme: expensemanager://
CORS_ORIGINS              # Comma-separated allowed web origins (dev default: Expo web ports; none in prod if unset)
ENABLE_INTERNAL_ROUTES    # "true" mounts /api/internal/* (never in production)
RATE_LIMIT_DISABLED       # "true" disables rate limits (CI/e2e only; ignored in production)
```

Frontend:
```
EXPO_PUBLIC_API_BASE_URL  # Backend API base (must be EXPO_PUBLIC_ prefix to be bundled)
```

## Key Reference Files

- `PROJECT_MEMORY/01-MASTER_STATE.md` — current feature status and what's in progress
- `PROJECT_MEMORY/03-CODING_PATTERNS.md` — code examples and patterns
- `PROJECT_MEMORY/05-QUALITY_STANDARDS.md` — quality gate checklist (feeds CE's `/ce-code-review` stage)
- `docs/solutions/` — Compound Engineering's institutional memory of past problems/fixes
- `README.md` — onboarding, setup, and getting started
- `ROADMAP.md` — project scope, phases, and known open work
- `PROJECT_MEMORY/10-AI_COLLABORATION.md` — agreed AI agent patterns, autonomous vs approval boundaries, lessons learned
- `PROJECT_MEMORY/MIGRATIONS.md` — log of major workflow/tooling changes and why they were made
