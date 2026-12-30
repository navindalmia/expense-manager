---
title: Manage Categories and Group-Shared Category Visibility - Plan
type: feat
date: 2026-12-26
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Manage Categories and Group-Shared Category Visibility - Plan

**Base:** `origin/staging` (5ff0579). Built in worktree `em-wt-categories`, branch `feat/manage-categories`. Covers the ROADMAP "Manage Categories screen" entry and issue #211 (category visibility within a group).

## Goal Capsule

- **Objective:** Group members can see and pick the categories their group uses, every expense always shows its real category, and each user can manage the categories they created from a Manage Categories screen that looks and behaves like Manage Themes and Manage Labels.
- **Means:** Share only the category row inside a group, derived from the group's expenses (KTD1); build the screen on a config-driven shared component (KTD6).
- **Authority:** The owner's decisions of 2026-12-26 (Key Decisions below) override anything in this plan. Anything the owner called open stays in Open Questions, not decided here.
- **Execution profile:** Standard code change across backend (Express/Prisma) and frontend (Expo). No schema migration in S1 or S2. S3 is data-risky and gated.
- **Stop conditions:** Stop and ask before any push, PR, CI run, EAS update, or migration against real data. Stop if S3 work is about to touch the owner's real database instead of a copy.
- **Ships:** the owner finishes shipping. The agent builds and verifies locally only (see Delivery and Rollout).

---

## Product Contract

### Summary

Categories stay per-user rows, but a category becomes visible to other members of any group that has an expense using it. Members can pick it; only its creator can rename, disable or enable it; built-ins are never editable. A new Manage Categories screen, reached from the Home overflow menu, lists the user's categories with usage and the same Edit / Disable / Enable actions as Themes and Labels. Creating a category whose name already exists returns the existing one.

### Problem Frame

Today the category dropdown shows built-ins plus the caller's own categories (`listCategories`), so a member never sees a category a group-mate created. Opening an expense whose category is another member's, or one that was disabled, shows a blank category because the edit screen finds the label only inside that list. The server also accepts a disabled category for new picks, and nothing stops two rows with the same label (codes `CUSTOM_X`, `CUSTOM_X_2`, or a custom label equal to a built-in). Categories also have no management screen, no rename and no re-enable, unlike Themes and Labels. The owner repeatedly asked that Theme, Label and Category share one design.

### Key Decisions (owner, 2026-12-26)

- KD1. **Only the category is shared within a group.** Any member can see it and choose which category an expense uses. Labels and themes stay private per user. Governs R1, R2, R5.
- KD2. **Only the creator edits, renames, disables or enables a category.** Built-ins (`userId` null) are never editable. Governs R8, R9.
- KD3. **A group's dropdown is built-ins + own + categories already used in that group**, derived from the group's expenses. Another member's unused custom categories are not visible. Governs R1.
- KD4. **Duplicates are handled by normalized name** (trim, case-insensitive): create returns the existing usable category, the dropdown shows a name once (caller's own wins), reports group by normalized name. A later merge feature and a DB unique index come only after existing duplicates are cleaned, and merge is tested on a copy of real data first. Governs R3, R4, R12, R13.
- KD5. **Staging:** S1 visibility + blank fix + disabled-pick rejection + dedupe-on-create; S2 Manage Categories screen + rename/enable/disable; S3 merge duplicates.

### Requirements

**Visibility and picking (S1)**
- R1. `GET /api/categories?groupId=` returns built-ins, the caller's own active categories, and active categories used by at least one expense in that group. The caller must be a member of the group. Without `groupId` it returns built-ins and own active categories, as today.
- R2. An expense's current category is always displayed on the edit screen and list, even when it is disabled, another member's, or hidden by name de-duplication.
- R3. Creating a category with a name equal (normalized) to a built-in, an own active category, or an active category used in the same group returns that existing category and creates nothing. A matching own disabled category is reactivated.
- R4. The dropdown shows each normalized name once. Precedence: own, then built-in, then another member's.
- R5. The server rejects a disabled category, or one outside the picker set for the expense's group, when it is chosen on create or when an update changes the category. An update that keeps the expense's existing category is never re-validated.
- R6. Old expenses keep a category that is later disabled.

**Manage Categories (S2)**
- R7. A Manage Categories screen, route and fifth Home overflow menu item follow the ManageThemes/ManageLabels layout and components.
- R8. `PATCH /api/categories/:id` renames the display label only (never `code`). `PATCH /api/categories/:id/enable` re-enables. Both, and the existing disable, are creator-only (403 `CATEGORY.NOT_OWNER`); built-ins are untouchable.
- R9. A rename or enable that would produce a normalized-name collision with a built-in or another of the user's categories is rejected 409 `CATEGORY.NAME_EXISTS`.
- R10. A usage endpoint returns each manageable category with group and expense counts scoped to the caller's accessible groups.
- R11. Every new user-facing string exists in EN and FR, with accessibility roles and labels on all new controls.

**Duplicates (S3)**
- R12. A read-only report lists existing duplicate groups before any change.
- R13. Merge repoints expenses to the kept category, in one transaction, only after being rehearsed on a copy of the owner's data with before/after counts compared. A DB unique index is added only when the report shows zero duplicates.

### Scope Boundaries

**Non-goals**
- Sharing labels or themes between users.
- Showing a member's unused custom categories to the group.
- Accent folding in name matching (`cafe` and `café` stay distinct). Revisit if the owner sees real cases.
- Spend totals per category on the Manage screen (see KTD7).
- Concurrency-proof name uniqueness before the index exists (the `code` retry in KTD3 is separate: it only prevents a 500 on a `code` collision and does not stop two same-name rows). A simultaneous double-create can still make two rows; the merge feature handles it. Considered and not built because the harm is a visible twin the owner can merge, and the index in S3 is the real fix.

**Deferred to Follow-Up Work**
- U9 (migrate ManageThemes/ManageLabels onto the shared component) is a separate PR after S2.
- Similar-expense suggestions keep using built-ins + own only (see Open Questions, Q5).
- Per-group "category last used" ordering, category icons or colors.
- Backend `groupId` composite index on `Expense(groupId, categoryId)`, if the derived query shows up as slow.

### Acceptance Examples

- AE1. Covers R1, R2. Member A creates "Padel" and uses it in group G. Member B opens G's dropdown and sees "Padel", and opens A's expense and sees "Padel" (not blank).
- AE2. Covers R1. Member A creates "Padel" but uses it only in group H. Member B in group G does not see it.
- AE3. Covers R3. B types "padel " in G's picker and taps Add. B gets A's category; no second row exists.
- AE4. Covers R5, R6. A disables "Padel". Older expenses still show "Padel"; a new expense or a category change to "Padel" returns 404 `CATEGORY_NOT_FOUND`; saving an old expense without touching its category succeeds for any member.
- AE5. Covers R8. B tries to rename A's "Padel" and gets 403. Anyone trying to rename "Food" (built-in) gets 403.

### Standards-first record (CLAUDE.md rule)

- Text compare/store: Unicode NFC, trim, collapse inner whitespace, case-fold (PROJECT_MEMORY/03-CODING_PATTERNS.md, "Text" row). Implemented as one pure function in the backend.
- Locale: BCP 47 tags `en` / `fr` (existing `isFrenchLocale`).
- Identifiers: category `code` is an internal unique key, never shown; ids are existing serial integers, not newly exposed (the DTO drops `userId`, KTD4).
- Money, dates, phone, email: not touched. No applicable standard beyond the above.

---

## Planning Contract

### Research summary

- `backend/src/services/categoryService.ts` has list, create (with `generateUniqueCode` check-then-create), `assertCategoryUsable` and `usableCategoryWhere` (global or own), and disable. There is no rename, enable or usage. `Category` has `code @unique`, `label`, `userId?`, `isActive`; no unique on `label`.
- `expenseService.createExpense` validates with `assertCategoryUsable` and no `isActive` check. `updateExpense` already validates only when the id changes (per `docs/solutions/logic-errors/revalidating-unchanged-per-user-theme-id-on-update-404s-other-group-members.md`) but also has no `isActive` check. Expense reads already `include: { category: true }`, and the frontend `Expense` type carries `category`.
- `frontend/src/screens/EditExpenseScreen.tsx` renders the selected label with `categories.find(...)?.label`, where `categories` is `GET /categories` plus locally created extras: that is the blank bug. `useExpenseData` calls `getCategories()` with no group.
- `themeService` and `labelService` are near-duplicates (199 and 191 lines); they differ in the field name (`name`), Label's totals vs Theme's usage, and system-row handling. `backend/src/lib/masterDataLookup.ts` (`findOrReactivate`) is already a shared helper both use. `ManageThemesScreen` (190 lines) and `ManageLabelsScreen` (183) differ only in the row subtitle, the loader, a system-row guard, and strings; `RenameModal` and the `manage-<x>-*` testIDs are already shared conventions.
- The frontend has no i18n layer. The established pattern is a per-feature strings module chosen by device locale (`frontend/src/i18n/expenseCardStrings.ts`, `resolveLocale.ts`). Manage Themes/Labels and `HomeMenu` labels are English literals. Backend error text is i18n keyed in `backend/src/locales/{en,fr}/translation.json` (a `CATEGORY` block exists).
- Menu today: About, Themes, Labels, Logout (`frontend/src/screens/HomeScreen.tsx`, test ids `home-menu-*`).
- Learnings applied: `expense-endpoints-must-scope-queries-to-callers-groups-and-return-same-404.md` (filter in the query, same 404), `wiring-up-dead-code-surfaces-its-latent-bugs.md` (the unused `getCategories`/`createCategory` envelope and `disable` path need real tests when first wired), `mount-only-fetch-in-always-mounted-modal-goes-stale.md` (the Manage screen and any picker must refetch on focus/open), `testing-on-a-real-phone-against-a-local-backend.md`.
- External research: none. The approach is settled and local patterns are strong (Theme/Label/Category triplets, masterDataLookup).

### Key Technical Decisions

- KTD1. **Visibility is derived, not stored.** "Used in group G" is `expense.some({ groupId: G })` on the category, evaluated in the query. No join table, no migration. The picker set for a group is a Prisma `where`: `isActive` and (`userId` null, or own, or used in G). One helper in `categoryService` owns it; `GET /categories`, `createCategory` dedupe, and the pick guard all call it. Rationale: matches KD3 exactly and cannot drift from the expenses table. Consequence: if the only expense using a foreign category is deleted or moved, it leaves the other member's dropdown; existing expenses still display it (R2).
- KTD2. **Name normalization is one pure function, compared in the application over a small candidate set** (built-ins + own + group-used rows, tens of rows), not with SQL `ILIKE`. This avoids `%`/`_` wildcard hazards and needs no column. A stored normalized column and the partial unique index come with S3, after backfill and cleanup. Rejected: `mode: 'insensitive'` equality as used by Theme/Label, because wildcard behavior for `_` and `%` in user text must be proven first and the app-side compare is both simpler and testable.
- KTD3. **Create is find-or-reactivate via the existing `findOrReactivate` helper** with category-specific finders: an active picker-set match is returned, an own disabled match is reactivated, otherwise create. `generateUniqueCode` collisions on `code` (P2002 from a concurrent create) retry a few times, since a 500 on a race is user-visible and the fix is small.
- KTD4. **Category API returns a DTO, not the Prisma row:** `{ id, code, label, isActive, isBuiltIn, isOwn }`. `userId` of other members is not exposed. The frontend `Category` type gains `isActive`, `isBuiltIn`, `isOwn`; existing consumers that read only `id`/`code`/`label` keep working, which also keeps older app builds compatible with the new server.
- KTD5. **One pick guard replaces `assertCategoryUsable` at both expense call sites:** `assertCategoryPickable(userId, groupId, categoryId)` fails closed with the same 404 `CATEGORY_NOT_FOUND` for missing, foreign-unused, and disabled. Update calls it only when `categoryId !== expense.categoryId`. `usableCategoryWhere` stays (built-in + own) for the similar-expense suggestion filter in S1.
- KTD6. **DRY decision (recommended): share the frontend screen, keep the backend services separate.**
  - Frontend: build a config-driven `ManageMasterDataScreen` (list, loading/error/empty states, row actions, `RenameModal`, per-row `canManage`, testID prefix, strings object, row subtitle renderer). Categories is its first consumer (U7). Migrating Themes and Labels onto it is a separate follow-up PR (U9) that must leave their existing tests, the `issue-90-manage-screens-enable-button` regression test, and the two committed Maestro baselines unchanged.
  - Backend: do not build a generic service factory. Prisma model delegates are not uniformly typed, so a factory needs `any` (banned by CLAUDE.md), and Category differs in meaningful ways: `label` field, `code`, group-shared visibility, built-in guard. Reuse what is already shared (`findOrReactivate`, `RenameModal`) and extract only small pure helpers a third caller actually needs (the name normalizer, an owner assertion if it repeats three times).
  - Why not copy-now-refactor-later: it creates a third 180-line copy, and the owner's rule is one design. Why not migrate all three in one PR: it touches two working screens and baselines in the same change as new behavior, so a visual regression could hide behind new work. Separating the migration keeps S2 reviewable and makes U9 a pure refactor with pixel-identical baselines as proof.
- KTD7. **Working default, pending the owner's answer to Q4: Manage Categories rows show usage counts (groups, expenses), like Themes, not spend totals like Labels.** `getLabelTotals` sums `Float` amounts, which #207 (exact money) will replace; a new consumer of float sums would add to that debt. Counts need no money handling.
- KTD8. **Rename and enable collision scope** is the same name-space the owner can see: built-ins and the owner's own rows (active or disabled, since a disabled row can be re-enabled into a duplicate, as in `themeService.renameTheme`). Collision with another member's category is allowed; it shows as one name in the dropdown (R4) and S3 can merge it.
- KTD9. **Frontend strings:** a `categoryStrings.ts` module (EN + FR, device locale) following `expenseCardStrings.ts`. The shared screen receives its strings from its config, so U9 can later pass translated Theme/Label strings with no screen change. `RenameModal`'s Save/Cancel literals get optional string props with English defaults, so existing callers are unchanged.
- KTD10. **Frontend picker data:** `useExpenseData` passes `groupId` to `getCategories`. `EditExpenseScreen` builds the picker items from the fetched list, plus locally created extras, plus the expense's own `category` object when its id is absent from the list (shown, selected, but not offered to new picks if disabled). The displayed label comes from that merged list. On Create, a `createCategory` result that is a returned existing row must not be appended twice. The merged current-category entry is for the selected display only: when a same-normalized-name item is already in the list it is not rendered as a second selectable row (R4).

### High-Level Technical Design

Picker set and pick guard (directional):

```text
pickerWhere(userId, groupId) =
  isActive = true AND (
    userId IS NULL                                  -- built-in
    OR userId = caller                              -- own
    OR expenses SOME { groupId = G }                -- used in this group
  )

list(userId, groupId?)   -> rows by pickerWhere (or built-in+own when no group)
                            -> de-duplicate by normalized name: own > built-in > other
create(userId, label, groupId?)
                         -> match in pickerWhere set by normalized name -> return it
                         -> else own disabled match -> reactivate
                         -> else create (retry code on P2002)
pick guard (expense create, or update when categoryId changed)
                         -> id in pickerWhere(userId, expense.groupId) else 404
```

Request flow for the edit screen:

```mermaid
sequenceDiagram
  participant E as EditExpenseScreen
  participant API as /categories?groupId
  participant X as /expenses/:id (category included)
  E->>API: getCategories(groupId)
  E->>X: getExpense(id)
  X-->>E: expense + category object
  API-->>E: picker set (deduped)
  E->>E: items = picker set + extras + expense.category if missing
  E-->>E: label shown from merged list (never blank)
```

### Assumptions

- The owner's Postgres is 17 and Prisma 6 (staging), so no new Prisma features are needed for S1/S2.
- R4's order (own, then built-in, then another member's) is the working rule; the owner fixed only "own wins", so the built-in-over-another-member step awaits confirmation in Q6.
- Disabling a category affects every member's new picks, because the disabled row leaves the group picker set. This follows from KD2 and is surfaced to the owner in Q3.

### System-Wide Impact

- Rename is visible to every member who has an expense in that category (one shared row). This is intended by KD1/KD2.
- Old app builds keep working: the response keeps `id`, `code`, `label`, and `groupId` is optional on both endpoints.
- The expense list, settlement and any report that shows `expense.category.label` already read the included row and need no change. Anything that groups by category should group by normalized label (R4, KD4); no such report exists yet, so the helper is exported for it.
- Future intents this does not block: per-user private labels/themes (the category sharing is derived from expenses, and labels/themes keep their own tables), recurring-expense themes (unaffected), Compact view/profile prefs #206 (the new screen uses the same list conventions, so a later density setting applies once in the shared component), exact money #207 (KTD7 avoids new float totals), settled payments (no coupling), search across category/label/theme (a normalized-name function and a single picker-set predicate are the natural search inputs).

### Risks and Dependencies

| Risk | Mitigation |
|---|---|
| Visibility predicate leaks another member's unused category or another group's usage | Filter in the Prisma `where`; two-user and cross-group tests (AE1, AE2); same 404 for foreign-unused as missing |
| Blank-category fix hides an unvalidated id on save | Update skips validation only for the unchanged id; changed ids go through the guard (AE4) |
| Extracting the shared screen regresses working Themes/Labels | Themes/Labels are not touched in S2; migration is U9 with characterization tests and unchanged baselines first |
| De-duplication hides a twin that old expenses still point to | R2: current category always shown from the expense's own object; reports use the normalized name |
| Disable by one member removes a category from the whole group's dropdown | Usage counts on the row; confirm option in Q3 |
| Existing real-data duplicates make S3 destructive | S3 starts with a read-only report, rehearsal on a copy of real data, reversible plan, characterization tests first (03-CODING_PATTERNS.md process rule 5) |
| Local test rig drift (Expo Go SDK 58, LAN IP, Docker, backend `node_modules`) | Delivery section checklist; no CI until the owner approves |
| `fix`/`feat` commit gates need a regression file named `issue-<N>-*` | Owner's session supplies the issue number before the first commit; the placeholder `issue-TBD` does not match the gate pattern, so rename on assignment |

---

## Implementation Units

Stage S1 = U1 to U5 (one PR). Stage S2 = U6 to U8 (one PR). U9 is its own PR. Stage S3 = U10 to U11.

### U1. Backend: normalization, picker set, DTO, dedupe-on-create

**Goal:** One home for category visibility, name matching and creation, with no behavior change to disable.
**Requirements:** R1, R3, R4; KTD1-KTD4.
**Dependencies:** none.
**Files:** `backend/src/services/categoryService.ts`, `backend/src/lib/normalizeName.ts` (new), `backend/src/lib/masterDataLookup.ts` (reuse, no change expected), `backend/src/services/__tests__/categoryService.test.ts`, `backend/src/lib/__tests__/normalizeName.test.ts` (new).
**Approach:**
- Add the pure normalizer (NFC, trim, collapse whitespace, case-fold).
- Add the picker-set where-builder and use it in `listCategories(userId, groupId?)`; map rows to the DTO and de-duplicate by normalized name with the precedence in R4.
- Rewrite `createCategory(userId, label, groupId?)` on `findOrReactivate`; retry `generateUniqueCode` on a `code` unique violation.
- Keep `usableCategoryWhere`; add `assertCategoryPickable` (KTD5) here.
**Patterns to follow:** `themeService.createTheme` (find-or-reactivate), `groupGuards.accessibleGroupWhere`.
**Execution note:** Write the two-user visibility tests first (AE1, AE2); they are the real risk.
**Test scenarios:**
- Happy: list with `groupId` returns built-ins, own active, and a category used by another member's expense in that group.
- Edge: category used only in a different group is absent; own disabled is absent; foreign disabled is absent.
- Edge: two same-name rows (own plus foreign) appear once, the own one; built-in plus foreign same name shows the built-in.
- Edge: normalizer maps `" Padel  "`, `"PADEL"`, and NFD/NFC `é` to equal keys; `cafe` and `café` stay different.
- Create returns an existing built-in, own active, or group-used match without inserting (assert no `create` call).
- Create reactivates an own disabled match; creates a new row with a unique `code` otherwise; retries when `code` collides once.
- Label containing `%` or `_` is matched literally.
- Error: `groupId` of a group the caller is not in is rejected (403 via `assertGroupMember`; inactive group 404).
**Verification:** `npx tsc --noEmit` and the new unit tests pass; no change to existing disable tests.

### U2. Backend: wire the pick guard into expense create and update

**Goal:** Reject disabled and out-of-group categories for new picks; keep unchanged categories valid.
**Requirements:** R5, R6; KTD5.
**Dependencies:** U1.
**Files:** `backend/src/services/expenseService.ts`, `backend/src/services/__tests__/expenseService.test.ts` (or the existing expense test file), `backend/src/__tests__/regression/issue-TBD-category-pick-guard.test.ts` (rename when the issue number exists).
**Approach:**
- Create: replace the `assertCategoryUsable` call with `assertCategoryPickable(requesterId, groupId, categoryId)`.
- Update: call it only when `categoryId !== expense.categoryId`, with `expense.groupId`.
- Expense reads include the raw category row (with `userId`); narrow that include to the DTO fields so another member's `userId` is not returned there either (KTD4).
**Execution note:** Confirm the new regression test fails against the current code (red) before the change, as CLAUDE.md requires.
**Patterns to follow:** the existing unchanged-id skip in `updateExpense`; `issue-90-unchanged-theme-label-not-revalidated.test.ts`.
**Test scenarios:**
- Create with a disabled own category returns 404 `CATEGORY_NOT_FOUND`.
- Create with another member's category used in this group succeeds; used only in another group returns 404.
- Update changing to a disabled category returns 404; update changing to a group-used foreign category succeeds.
- Covers AE4. Update by a second member that resubmits an unchanged (foreign or disabled) category succeeds with no category lookup for validation.
- Edge: the similar-expense suggestion pool still excludes foreign categories (unchanged behavior, pinned).
**Verification:** regression test red before, green after; `tsc` clean.

### U3. Backend: controller, route, schema, i18n for S1

**Goal:** Expose `groupId` on list and create, with validated input and translated errors.
**Requirements:** R1, R3; KTD4.
**Dependencies:** U1.
**Files:** `backend/src/controllers/categoryController.ts`, `backend/src/routes/categoryRoutes.ts`, `backend/src/schemas/categorySchema.ts`, `backend/src/locales/en/translation.json`, `backend/src/locales/fr/translation.json`, `backend/src/controllers/__tests__/categoryController.test.ts`.
**Approach:** Zod query schema for optional integer `groupId`; create body gains optional `groupId`; controllers pass it through; no new error keys needed in S1 beyond reuse of existing ones.
**Test scenarios:**
- `GET /categories` without `groupId` keeps today's response shape plus the new flags.
- Non-numeric `groupId` returns 400 through the existing ZodError mapping in `backend/src/middlewares/errorHandler.ts`.
- Unauthenticated request returns 401.
**Verification:** controller tests green; manual curl against the local backend returns the DTO.

### U4. Frontend: picker and display fixes

**Goal:** The edit screen always shows the expense's real category and the picker uses the group's category set.
**Requirements:** R1, R2, R4; KTD4, KTD10.
**Dependencies:** U3.
**Files:** `frontend/src/services/categoryService.ts`, `frontend/src/screens/EditExpenseScreen/hooks/useExpenseData.ts`, `frontend/src/screens/EditExpenseScreen.tsx`, `frontend/src/screens/__tests__/EditExpenseScreen.test.tsx`, `frontend/src/services/__tests__/categoryService.test.ts` (new), `frontend/src/__tests__/regression/issue-TBD-category-label-never-blank.test.tsx`.
**Approach:**
- `getCategories(groupId?)` and `createCategory(label, groupId?)`; extend the `Category` type with the DTO flags.
- `useExpenseData` passes `groupId`; `EditExpenseScreen` merges the expense's `category` into the picker source and de-duplicates the `extraCategories` append.
- The picker refetches when opened or the screen refocuses (mount-only fetch learning).
**Test scenarios:**
- Edit an expense whose category is not in the fetched list (foreign or disabled): label renders, not "Select category...".
- Covers AE1. The picker lists a group-used category from another member.
- Creating a name that the server returns as an existing row does not add a duplicate entry to the list.
- A disabled current category is selected and shown but is not offered as a new pick.
- Envelope unwrap: `getCategories` and `createCategory` return the unwrapped data (first real exercise of the helper under test).
**Verification:** Vitest passes; the Maestro visual flow in U5 shows the label.

### U5. S1 end-to-end proof

**Goal:** Prove the blank-label fix in the real app and with two users.
**Requirements:** R1, R2, R3, R5.
**Dependencies:** U1-U4.
**Files:** `maestro-flows/visual/edit-expense-foreign-category-label.yaml` and its `.png` baseline (baseline can only be taken from a failing `assertScreenshot` run; see the committed learning `3ca7804`), `e2e/regression/issue-TBD-category-shared-in-group.spec.ts`, `backend/prisma/seed.ts` or the e2e fixture seeding, whichever the Maestro QA fixtures use.
**Approach:** Seed a second user with a group-shared custom category; the Maestro flow opens that expense and asserts the label and a screenshot. The Playwright regression covers two-user visibility.
**Execution note:** The baseline PNG is produced by CI after the owner approves; locally the flow is run for function only.
**Test scenarios:** the flow asserts the visible category text on an expense whose category belongs to another member; the Playwright spec asserts AE1, AE2 and AE3 end to end.
**Verification:** flow and spec pass in CI after approval; `/ce-code-review` receipt exists before any push.

### U6. Backend: rename, enable, usage

**Goal:** Creator-only management endpoints with collision protection.
**Requirements:** R8, R9, R10, R11; KTD8.
**Dependencies:** U1.
**Files:** `backend/src/services/categoryService.ts`, `backend/src/controllers/categoryController.ts`, `backend/src/routes/categoryRoutes.ts`, `backend/src/schemas/categorySchema.ts`, `backend/src/locales/en/translation.json`, `backend/src/locales/fr/translation.json`, `backend/src/services/__tests__/categoryService.test.ts`, `backend/src/controllers/__tests__/categoryController.test.ts`, `backend/src/__tests__/regression/issue-TBD-category-ownership.test.ts`.
**Approach:**
- `renameCategory`, `enableCategory`, `getCategoryUsage(userId, includeDisabled)` in the shape of the theme equivalents; routes `PATCH /:id`, `PATCH /:id/enable`, `GET /usage` (register `/usage` before `/:id`).
- Update the `NOT_OWNER` message to "rename, disable or enable" and add `NAME_EXISTS` in EN and FR.
- Usage lists built-ins (read-only) and the caller's own categories (see Q2), counts scoped to the caller's accessible groups.
**Test scenarios:**
- Owner renames: `label` changes, `code` unchanged.
- Rename to `" food "` (built-in, normalized) returns 409 `CATEGORY.NAME_EXISTS`; rename to an own disabled row's name returns 409; same name with only case changed on itself succeeds.
- Covers AE5. Non-owner rename, disable and enable return 403; built-in returns 403; missing id returns 404.
- Enable is idempotent when already active; enable that would collide with an active same-name category returns 409.
- Usage counts exclude groups the caller is not in and never include other users' categories.
- Two-user: the owner renaming is reflected in the other member's picker list.
**Verification:** tests green; manual curl against the local backend.

### U7. Frontend: shared screen, Manage Categories, route, menu item, strings

**Goal:** The screen, designed like Themes and Labels, reachable from the menu.
**Requirements:** R7, R10, R11; KTD6, KTD7, KTD9.
**Dependencies:** U6.
**Files:** `frontend/src/components/ManageMasterDataScreen.tsx` (new), `frontend/src/screens/ManageCategoriesScreen.tsx` (new), `frontend/src/i18n/categoryStrings.ts` (new), `frontend/src/services/categoryService.ts`, `frontend/src/types/navigation.ts`, `frontend/App.tsx`, `frontend/src/screens/HomeScreen.tsx`, `frontend/src/components/RenameModal.tsx`, `frontend/src/components/__tests__/ManageMasterDataScreen.test.tsx` (new), `frontend/src/screens/__tests__/ManageCategoriesScreen.test.tsx` (new), `frontend/src/screens/__tests__/HomeScreenAboutEntry.test.tsx`.
**Approach:**
- Copy the Themes layout and styles into the shared component without changing them; testIDs `manage-categories-*` follow the `manage-<x>-*` convention; `canManage(row)` hides buttons for built-ins; disabled rows dimmed with the tag and an Enable button.
- Add accessibility roles and labels to the row actions (the existing screens have none; the new component sets the standard, and U9 inherits it, which is a visible change to Themes/Labels to approve there).
- Refetch on focus.
- Menu: add `home-menu-categories` navigating to `ManageCategories`; position per Q1.
- `RenameModal` gains optional Save/Cancel/placeholder strings (English defaults).
**Patterns to follow:** `ManageThemesScreen.tsx`, `ManageLabelsScreen.tsx`, `HomeMenu.tsx`, `expenseCardStrings.ts`.
**Test scenarios:**
- Lists built-ins without buttons and own categories with Edit/Disable; a disabled row shows the tag and Enable; Enable and Disable call the service and update the row.
- Rename success updates the label; a 409 collision keeps the modal open with the inline error (same as Labels).
- Empty state, loading state, error state with retry.
- French device locale renders the French strings; English otherwise.
- Menu item navigates to `ManageCategories` (extend `HomeScreenAboutEntry.test.tsx`).
- Row actions expose accessibility roles and labels.
**Verification:** Vitest passes; `tsc` clean.

### U8. S2 proof and documentation

**Goal:** Visual baseline, E2E coverage, and user-facing docs for the new screen.
**Requirements:** R7, R11.
**Dependencies:** U7.
**Files:** `maestro-flows/visual/manage-categories-screen.yaml` (+ `.png` baseline from CI), `maestro-flows/visual/manage-categories-rename-modal-screen.yaml` (+ baseline), `e2e/regression/issue-TBD-manage-categories-ownership.spec.ts`, `docs/FEATURES.md`, `PROJECT_MEMORY/01-MASTER_STATE.md`, `ROADMAP.md` (tick the entry), `docs/solutions/` entry via `/ce-compound`.
**Approach:** Flows copy `manage-themes-screen.yaml`; the Playwright spec covers a non-owner seeing no buttons and the owner's rename showing in the other member's picker.
**Verification:** baselines generated by a failing-first CI run after the owner approves the local test.

### U9. Follow-up PR: move Manage Themes and Labels onto the shared screen

**Goal:** Remove the two copies without changing how they look.
**Requirements:** KTD6.
**Dependencies:** U7 merged to staging and approved for promotion.
**Files:** `frontend/src/screens/ManageThemesScreen.tsx`, `frontend/src/screens/ManageLabelsScreen.tsx`, their tests, `frontend/src/__tests__/regression/issue-90-manage-screens-enable-button.test.tsx` (must stay green unmodified).
**Execution note:** Characterization first: run the existing Themes/Labels tests and Maestro flows against the shared component before deleting anything. Pixel-identical baselines are the acceptance proof. Labels shows Edit on system rows today; the migration decision on that quirk belongs to the owner (Q7).
**Test scenarios:** existing tests unchanged and green; the two committed baselines compare equal.
**Verification:** no baseline file changes in the diff.

### U10. S3: duplicate report and merge

**Goal:** Let the owner pick which duplicate to keep and repoint expenses, safely.
**Requirements:** R12, R13; KD4.
**Dependencies:** S1 and S2 live in prod.
**Files (planned, to be detailed in a separate ce-plan before work starts):** `backend/src/services/categoryService.ts` or a new `categoryMergeService.ts`, a read-only script under `scripts/`, tests, a Maestro flow if a merge UI is added.
**Execution note:** Do not start until the owner approves S3 as its own plan. Order: (1) read-only duplicate report against a copy; (2) characterization tests; (3) merge in one transaction with before/after counts per category and per group; (4) rehearse on a copy of the owner's real data; (5) only then run for real, with a reversible plan (keep the merged-away row disabled, not deleted, until verified). Per-expense totals must be identical before and after.
**Test scenarios (outline):** merge repoints all expenses and audits (`CategorySuggestionAudit` references both ids); merged-away row disabled; counts match; permission (only a creator merges their own, and who may keep another member's row is Q8).
**Verification:** rehearsal output attached to the PR; zero count differences.

### U11. S3: unique index (only after cleanup)

**Correction (independent design review, 2026-12-28):** the index must be per owner, never global: unique `(userId, normalizedName) WHERE userId IS NOT NULL`, plus a separate unique index on `normalizedName WHERE userId IS NULL` for built-ins. Members legitimately keep same-named rows, so U10/R13 count duplicates per owner only; own-versus-built-in stays an application rule. Backfill with the app's `normalizeName`, not SQL `lower()`. `insertCategory` treats every P2002 as a `code` collision today and must tell the name index apart.

**Open owner decisions from the same review:** (1) before S2: a creator who has left a group can still rename or disable a category that group's expenses use (R8); (2) not blocking S1: title suggestions skip past expenses that use another member's category (Q5).

**Goal:** Make duplicates impossible at the database.
**Requirements:** R13.
**Dependencies:** U10 run on real data with zero remaining duplicates.
**Files:** a Prisma migration adding a normalized-name column with backfill and a partial unique index (raw SQL, since Prisma cannot express a partial index), `backend/prisma/schema.prisma`.
**Execution note:** Standards-first: record the normalization (NFC plus case-fold) in the migration. Verify on a copy first. This is the data-contract change; it is the only migration in the whole plan.
**Test scenarios:** insert of a normalized duplicate fails; concurrent double-create produces one row and a handled conflict.
**Verification:** migration applies cleanly on a copy of real data.

---

## Verification Contract

| Check | Command or evidence | When |
|---|---|---|
| Types | `cd backend && npx tsc --noEmit`; frontend `npx tsc --noEmit` | every unit |
| Backend tests | `cd backend && npm test` | U1-U3, U6 |
| Frontend tests | `cd frontend && npm test -- --run` | U4, U7 |
| Red before green | each regression file shown failing on the pre-change code | U2, U4, U6 |
| Two-user tests | backend service tests plus Playwright spec | U1, U2, U5, U6, U8 |
| Maestro flows and baselines | CI `e2e-mobile` after owner approval | U5, U8 |
| Regression gate | `npm run test:regression`, `npm run test:gate` (CI is authoritative) | before PR |
| `/ce-code-review` | real skill dispatched per stage; receipt before any push | every stage |
| Local phone test | owner, on the rig described below | before any push |

## Definition of Done

- Each stage passes its row in the table above, with `/ce-code-review` approved, and no abandoned-attempt code left in the diff.
- Every new string exists in EN and FR; new controls have accessibility roles and labels.
- A regression file `issue-<N>-*` exists for each fix (number from the owner's issue; `TBD` until then).
- `docs/FEATURES.md`, `ROADMAP.md`, and `PROJECT_MEMORY/01-MASTER_STATE.md` updated at the feature boundary; a `docs/solutions/` entry written via `/ce-compound`.
- Nothing pushed or promoted without the owner's explicit approval at each gate.

---

## Delivery and Rollout (owner process constraints)

1. **Follow every project standard:** CLAUDE.md, `PROJECT_MEMORY/05-QUALITY_STANDARDS.md`, `/ce-code-review` required, `tsc`, tests with the code, regression gates, standards-first record above.
2. **Where it is built:** worktree `em-wt-categories`, branch `feat/manage-categories` from `origin/staging`.
3. **Local test first, by the owner, on the phone.** The rig is the `em-wt-localtest` worktree. Preconditions, all easy to forget:
   - Docker must be started (Postgres).
   - The phone's Expo Go is SDK 58, so the local frontend needs the SDK-58 throwaway recipe in `docs/solutions/developer-experience/testing-on-a-real-phone-against-a-local-backend.md` (never committed).
   - The LAN IP drifts; set the override in `frontend/.env.local`, restart Metro with `--clear`, force-close Expo Go.
   - The backend needs a `node_modules` symlink from another worktree.
   - Seed a second user and a shared group so AE1 to AE5 can be exercised by hand.
4. **No push, no PR, no CI run until the owner approves the local test.** Then the owner approves merge to staging. Then the owner approves promotion to prod.
5. **Per stage:** S1, S2, U9 and S3 each go through steps 3 and 4 separately. S1 alone fixes the reported blank-category complaint.
6. **No EAS update or OTA** without an explicit channel decision from the owner. OTA cannot carry the SDK-58 recipe anyway, which is throwaway.
7. **S3 touches real data:** copy first, staging next, prod last, never the live database for a rehearsal.

---

## Open Questions

Resolve before the named unit; none blocks S1.

- Q1. **Menu position of "Categories" (before U7).** Options: (a) after Labels, before Logout, so the three manage entries sit together and Logout stays last; (b) alphabetical; (c) between About and Themes. Recommendation: (a). Item text "Categories", screen title "Manage Categories", matching "Themes"/"Labels".
- Q2. **What the Manage screen lists (before U6/U7).** Options: (a) built-ins read-only plus own categories; (b) also categories shared into the user's groups, read-only. Recommendation: (a) for S2, because the screen is for what you manage and shared ones already appear in the picker; (b) can follow if the owner wants visibility there.
- Q3. **Disabling a category others use (before U7).** It leaves the group's picker for everyone's new picks, old expenses keep it. Options: (a) no confirmation, as Themes/Labels do, with usage counts on the row as the warning; (b) a confirm dialog when other members' expenses use it. Recommendation: (a) for consistency; (b) if the owner prefers safety. Needs the usage endpoint to report "used by others" (small addition).
- Q4. **Row subtitle (before U7).** Usage counts (recommended, KTD7) vs spend totals like Labels.
- Q5. **Title autocomplete suggestions across groups (before U2).** Today suggestions drop expenses whose category is not built-in or own. After S1 a past expense in the same group with a group-used category is a valid suggestion for that group, but the suggestion endpoint takes no group. Recommendation: leave unchanged in S1 (safe, no new leak), and revisit when the owner reports a missed suggestion.
- Q6. **Same-name precedence (before U1).** Built-in over another member's is assumed; the owner only specified "own wins".
- Q7. **Labels shows Edit on system rows; Themes hides it (before U9).** Keep each quirk, or standardize on hiding. Recommendation: hide, since system rows cannot be edited server-side.
- Q8. **Merge permissions (before U10).** A user can only merge categories they created. Whether a creator may merge another member's twin into theirs is unresolved. Recommendation: no; instead repoint only the merger's own twin, and leave cross-member twins as one displayed name.
- Q9. **Accent folding (before U1).** Currently not folded. Confirm that is acceptable for French users (`Café` vs `Cafe`).
- Q10. **Translating Themes/Labels strings during U9** so all three Manage screens are consistent in French. Recommendation: yes, since the shared screen takes a strings object.

---

## Sources and Research

- `backend/src/services/categoryService.ts`, `themeService.ts`, `labelService.ts`, `backend/src/lib/masterDataLookup.ts`, `backend/src/services/expenseService.ts`, `backend/src/services/groupGuards.ts`, `backend/prisma/schema.prisma`.
- `frontend/src/screens/ManageThemesScreen.tsx`, `ManageLabelsScreen.tsx`, `EditExpenseScreen.tsx`, `EditExpenseScreen/hooks/useExpenseData.ts`, `components/HomeMenu.tsx`, `components/RenameModal.tsx`, `i18n/expenseCardStrings.ts`.
- `docs/solutions/logic-errors/revalidating-unchanged-per-user-theme-id-on-update-404s-other-group-members.md`, `docs/solutions/security-issues/expense-endpoints-must-scope-queries-to-callers-groups-and-return-same-404.md`, `docs/solutions/logic-errors/wiring-up-dead-code-surfaces-its-latent-bugs.md`, `docs/solutions/logic-errors/mount-only-fetch-in-always-mounted-modal-goes-stale.md`, `docs/solutions/developer-experience/testing-on-a-real-phone-against-a-local-backend.md`.
- Prior plans: `docs/plans/2026-08-31-001-feat-intelligence-layer-themes-labels-autocomplete-plan.md` (KTD7 ownership model), `docs/plans/2026-09-27-001-feat-theme-label-ux-and-autocomplete-plan.md` (Manage Themes, find-or-reactivate).
- `ROADMAP.md` "Manage Categories screen" entry (PR #126); `PROJECT_MEMORY/03-CODING_PATTERNS.md` "Standards first".
