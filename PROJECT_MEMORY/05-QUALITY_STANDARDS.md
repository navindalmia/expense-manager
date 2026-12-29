# Quality Standards & Review Gates

**For code reviews, security checks, and architectural decisions**  
**Last Updated:** 2026-09-14  
**Status:** Detailed reference — the condensed, always-in-context version that `/ce-code-review` actually applies lives in [CLAUDE.md](../CLAUDE.md#code-review-standards-applies-to-ce-code-review). Keep both in sync when either changes.  
**Navigation:** See [01-MASTER_STATE.md](./01-MASTER_STATE.md) for current project status

---

## 🏗️ ARCHITECTURE PRINCIPLES

### SOLID Principles
- **S**ingle Responsibility: One class/function = one reason to change
- **O**pen/Closed: Open for extension, closed for modification
- **L**iskov Substitution: Derived classes must be substitutable for base
- **I**nterface Segregation: No client depends on unnecessary interfaces
- **D**ependency Inversion: Depend on abstractions, not concrete implementations

### Design Patterns
- **DRY** - Don't Repeat Yourself (avoid code duplication)
- **KISS** - Keep It Simple, Stupid (avoid over-engineering)
- **YAGNI** - You Aren't Gonna Need It (don't build features you won't use)
- **SOC** - Separation of Concerns (distinct responsibilities in separate modules)
- **MVP** - Minimum Viable Product (smallest feature set to validate)

---

## 🔒 SECURITY CHECKLIST (OWASP Top 10:2025)

CE's `security-reviewer` persona already hunts injection (SQL/XSS/shell), auth/authz bypass, secrets-in-code-or-logs, SSRF, path traversal, and insecure deserialization generically at high confidence — no need to restate those here. This checklist is specifically the gaps beyond that: things CE explicitly does *not* auto-flag as "generic hardening advice," plus categories that jumped in the 2025 revision.

- ✅ **Rate limiting** on brute-forceable endpoints (login, password reset, OTP) — CE will not flag this on its own
- ✅ **Password hashing** (bcrypt, never reversible); generic error messages on auth failures (no user enumeration)
- ✅ **Supply chain (A03:2025):** new/updated dependencies audited (`npm audit`), no unpinned or unmaintained packages introduced
- ✅ **Security misconfiguration (A02:2025):** no debug/verbose mode, stack traces, or internal error detail reaching production responses
- ✅ **Exceptional conditions (A10:2025):** error/failure paths fail closed, not open (e.g. an auth check that errors must deny, not allow, access)

See `CLAUDE.md` → Code Review Standards for the condensed version `/ce-code-review` actually applies; keep both in sync.

---

## 📏 PRINCIPLES RATCHET (automatic, every review and every PR)

`node scripts/principles-check.js --report --base <base>` compares the diff against `scripts/principles-baseline.json` and fails only on NEW violations. `/ce-code-review`'s project-standards reviewer MUST run it and report each new violation as a finding with its rule id. CI runs the same script as the `principles-check` job on every pull request.

| Rule | Checks |
|---|---|
| P1-any | `any`, `as any`, `@ts-ignore`, `@ts-expect-error`, eslint-disable in non-test TS |
| P2-raw-error / P2-apperror-literal | `throw new Error(` in backend; AppError message that is not an existing i18n key |
| P3-console | `console.log/warn/error/debug/info` outside the logger util |
| P4-jsx-string | hardcoded user-facing JSX string (escape: `// i18n-exempt: <reason>`) |
| P5-route-auth / validation / ratelimit | Express routes missing auth middleware, Zod validation, or a limiter on auth-type routes (allowlist: `scripts/principles-allowlist.json`) |
| P6-func-size / file-size | function over 80 lines / file over 400 lines, fails only when it grows |
| P7-duplication | jscpd clone (min 50 tokens) involving added lines |
| P8-missing-test | new service/controller/hook file without a test (others warn) |
| P9-unused-export | newly added export referenced nowhere else (warn) |

Raising the baseline or exempting a rule needs a written reason (`Principles-Baseline-Raise:` / `Principles-Exempt:` commit trailer). Details: `docs/solutions/tooling-decisions/principles-ratchet-check.md`.

---

## 📋 CODE REVIEW GATE

**PASS Criteria:**
- ✅ No hardcoded secrets
- ✅ SOLID principles followed
- ✅ No DRY violations
- ✅ Tests exist and pass
- ✅ Security checklist complete
- ✅ Error handling present
- ✅ Documentation updated

**FAIL Criteria:**
- ❌ Security vulnerabilities detected
- ❌ Tests missing or failing
- ❌ Test coverage drops below target
- ❌ Breaking changes undocumented
- ❌ No validation on user input

---

## 📊 CODE QUALITY CHECKLIST

### Readability
- ✅ Meaningful names (variables, functions, classes)
- ✅ Comments explain WHY, not WHAT
- ✅ No callback hell (async/await or promises)
- ✅ Functions extracted when they do more than one thing or their size interferes with reading the file (no fixed line count — see CLAUDE.md)
- ✅ Consistent formatting
- ✅ TypeScript strict mode

### Performance
- ✅ No N+1 queries
- ✅ Database indexes on frequently filtered columns
- ✅ Memoization for expensive calculations
- ✅ Lazy loading for large lists
- ✅ No memory leaks (cleanup effects, unsubscribe)

### Error Handling
- ✅ Try-catch on async operations
- ✅ Meaningful error messages
- ✅ Error codes for programmatic handling
- ✅ Logging at appropriate levels
- ✅ No silent failures
- ✅ Retry logic for transient failures

### Data & State
- ✅ Single source of truth (no duplication)
- ✅ Immutability where appropriate
- ✅ State validated at runtime
- ✅ No shared mutable state

---

## 🧪 TEST REVIEW GATE

CE's `testing-reviewer` persona is explicitly told to ignore aggregate coverage percentages — it flags specific untested branches instead. No coverage-% target is tracked here.

**PASS Criteria:**
- ✅ Happy path + error cases + edge cases covered
- ✅ Specific untested branches that matter (new error paths, lifecycle guards, early returns) are covered
- ✅ Tests independent (no interdependencies)
- ✅ Assertions specific and clear
- ✅ <30s total execution time
- ✅ Descriptive test names
- ✅ **User-facing/UI changes have real E2E coverage** (a Maestro flow, or an integration test hitting a real running backend+DB) — mocked unit/component tests alone are not sufficient proof a user-facing feature actually works end-to-end. Added 2026-09-14 after the intelligence-layer feature (Theme/Category/Label UI) shipped with zero E2E coverage despite full mocked-test coverage.
- ✅ **Bug fixes show red-before-green evidence** — the regression test was confirmed failing against the pre-fix code (for the right reason), then passing after the fix, not just "tests pass now." Note explicitly in the PR/commit if this step was genuinely skipped (e.g. a fix applied reactively from a review finding without first reverting it).
- ✅ **New features ship with a regression test, not just bug fixes** — a `feat(...)` commit needs a test the same way a `fix(...)` commit does; functional E2E (above) proves a UI feature works, but backend-only or logic-level features still need their own test. Added 2026-09-19, mechanically enforced by `.claude/hooks/pre-commit-quality-gate.js`'s Rule 2 (broadened from `fix(`-only).
- ✅ **UI changes have a visual-regression (screenshot) baseline where feasible** — functional E2E/Maestro assertions prove a feature *works*, not that it *looks* right; an unintended layout/color/spacing change can pass every functional check. This repo's Maestro `assertScreenshot` baselines (`maestro-flows/visual/*.yaml`) are the mechanism, gated by `.claude/hooks/pre-commit-quality-gate.js`'s Rule 3. Deliberately an exempt-trailer (`Visual-Regression-Exempt: <reason>`) rule rather than a hard block, since generating/verifying a baseline needs Android emulator access most dev environments (including cloud sandbox sessions) don't have — added 2026-09-19 after a session shipped real UI changes (#47's delete-group button, #50/#51's currency picker) with full functional coverage but zero visual-regression coverage.
  - A PR that changes a screen's layout, spacing or visible elements must refresh that screen's baseline in the same PR from a CI-emulator screenshot (`maestro-debug-output-N` artifact), never by lowering the threshold or quarantining the flow; an exempt trailer on a layout change means naming the stale baselines in the PR.

**FAIL Criteria:**
- ❌ Hardcoded timing (sleep/delays) — use `waitFor`/condition-polling on the real side effect instead, even when the underlying behavior (e.g. a debounce) has a genuine built-in delay
- ❌ Silent test failures
- ❌ Vague test names
- ❌ Tests that depend on execution order
- ❌ A user-facing feature merged with only mocked-service tests and no E2E/live-backend coverage anywhere in the repo

---

## 🎯 TEST STRUCTURE CHECKLIST

### Unit Tests
- ✅ Happy path tested
- ✅ Error cases tested (validation, not found, unauthorized)
- ✅ Edge cases tested (empty, null, boundaries)
- ✅ External dependencies mocked
- ✅ No hardcoded delays

### Test Names
```typescript
// ❌ WRONG
it('test create', () => {})

// ✅ RIGHT
it('should create expense with correct group when valid data provided', () => {})
it('should throw validation error when amount is negative', () => {})
it('should reject duplicate email without revealing existence', () => {})
```

---

## 📑 API DESIGN STANDARDS

### Endpoints
- ✅ Proper HTTP methods (GET, POST, PATCH, DELETE)
- ✅ Correct status codes (200, 201, 400, 401, 403, 404, 429, 500)
- ✅ Consistent response format (JSON structure)
- ✅ Meaningful error responses (include code + message)

### Response Format
```json
{
  "success": true,
  "data": { ... },
  "message": "Resource created"
}

{
  "success": false,
  "error": "VALIDATION_ERROR",
  "message": "User-friendly message",
  "details": { ... }
}
```

---

## 🖥️ FRONTEND STANDARDS

### Components
- ✅ Single Responsibility (one purpose)
- ✅ Props documented (types, required)
- ✅ No prop drilling (use Context for deep nesting)
- ✅ Accessibility (ARIA labels, semantic HTML)
- ✅ Responsive (phone, tablet, desktop)
- ✅ Error boundaries for error handling
- ✅ `testID` set on interactive/key display elements (see Test Automation IDs below)

### Test Automation IDs (`testID`)

Every interactive element (buttons, inputs, switches, touchables) and any element E2E/Maestro flows assert against must set React Native's `testID` prop — it maps automatically to `resource-id` on Android and `accessibilityIdentifier` on iOS, so one prop covers both platforms plus Playwright-for-web. Do not set `resource-id` directly; always use `testID`.

**Naming convention:** `screen-component-role`, kebab-case, e.g.:
```tsx
<TextInput testID="login-email-input" ... />
<TouchableOpacity testID="login-submit-button" ... />
<View testID="expense-list-item-{id}" ... />
```

**Why:** i18n (EN/FR) makes text-based selectors unreliable — a testID is locale-independent and won't break when a label changes language. This repo already relies on stable selectors for Maestro E2E and Playwright.

**Review gate:** new/changed interactive elements without a `testID` should be flagged in `/ce-code-review`.

### Performance
- ✅ Memoization (React.memo, useMemo, useCallback)
- ✅ Code splitting (lazy load routes, modals)
- ✅ Image optimization
- ✅ Bundle size monitored

---

## 🗄️ DATABASE STANDARDS

### Schema
- ✅ Foreign key constraints enforced
- ✅ Unique constraints where needed
- ✅ Timestamps (createdAt, updatedAt, deletedAt if soft-delete)
- ✅ Data validated at schema level

### Queries
- ✅ No N+1 queries
- ✅ Proper indexes on filtered columns
- ✅ Transactions for multi-step operations
- ✅ Migrations versioned and tested

---

## ✅ DEPLOYMENT CHECKLIST

- ✅ Code compiles (no TypeScript errors)
- ✅ All tests pass (backend + frontend)
- ✅ Security checklist complete
- ✅ Code review passed
- ✅ No uncommitted changes
- ✅ Git history clean
- ✅ Mobile testing done (Expo Go)
- ✅ Ready for git tag and push

---

**When in doubt:** Ask "Does this follow SOLID principles and pass the security checklist?" ✨
