# Staging environment: owner setup guide

Owner decision: every rule that applies to a merge into `master` applies to `staging` too (same required checks, same hooks, same mandatory `/ce-code-review`, regression, E2E and visual-baseline rules).

Everything in the repo is **inert** until you set the repo variable `STAGING_ENABLED=true`. Merging the code changes nothing for production.

## Read before enabling

- **Red check warning:** until the `staging` branch exists and the `hotfix` label is created, every PR into `master` shows a red `promotion-source` check. Make it a *required* check only after the first successful `staging -> master` promotion rehearsal.
- **Protect `staging` BEFORE setting `STAGING_ENABLED`:** `deploy-staging` runs on any push to `staging` once enabled, so unprotected `staging` means anyone with push access can deploy to the staging backend without review (step 3 before step 8).
- **`promotion-source` trust model:** it runs on `pull_request_target` from the base branch (PR code is never executed), rejects fork PRs, and `.github/` plus `scripts/promotion-source.js` are CODEOWNERS-protected (`@navindalmia`). For that to bind, **master's protection must require a PR with approval AND "Require review from Code Owners"**.
- **`hotfix` label is a convention, not an enforced control.** Anyone with triage access can add it, and a workflow cannot tell who did. The real safeguard is the required owner approval on every PR into `master`. No actor check is attempted (simplest honest option).
- **Render Blueprint:** if a Blueprint is connected to this repo with auto-sync, merging `render.yaml` WILL make Render try to create the staging service. Either leave the Blueprint unsynced, or create the service by hand first (step 6).
- **Android versionCode:** `eas.json` `autoIncrement` is not used because it cannot write to the dynamic `app.config.js`; both variants derive an increasing `versionCode` from the build time (override with `STAGING_VERSION_CODE` / `PRODUCTION_VERSION_CODE`).
- **Placeholder guard:** the staging APK build and OTA jobs fail while `EXPO_PUBLIC_API_BASE_URL` still contains `REPLACE-` (`scripts/check-staging-config.js`).

## Flow

feature branch -> PR into `staging` -> auto-deploy staging backend + OTA to the staging app -> you test -> PR `staging` -> `master` (merge commit, not squash) -> production deploy. Hotfix: branch from `master`, PR to `master` with the `hotfix` label, then back-merge `master` into `staging`.

## Owner manual steps (in order)

1. **Check Render quota first.** Free instance hours are per workspace; a second always-on service may exhaust them and suspend production. Check the Render dashboard before step 5.
2. **Create the branch** (after the staging PR is merged): `git switch master && git pull && git switch -c staging && git push -u origin staging`.
3. **Branch protection / rulesets** (Settings > Branches). Copy master's *current* rules onto `staging` exactly (whatever Settings shows for master today), including required checks `backend-test` and `frontend-test`. Then for `master`: require a PR, require approval, no bypass for admins, block force pushes and deletions, require `promotion-source` as a check. When `regression-gate` / `e2e-regression` are promoted to required on master, promote them on `staging` in the same step. Private-repo plan limits may apply; if rules cannot be enforced, the `promotion-source` check plus convention is the fallback.
4. **Environments** (Settings > Environments): create `staging` (no reviewers) and `production` (required reviewer = you, deployment branch = `master`). Optional: move deploy secrets into them (the workflows here read repo-level secrets and will keep working).
5. **Neon**: create a separate project (safer for free caps) or a branch for staging; copy its connection string. It must never be the production URL.
6. **Render**: create web service `expense-manager-staging` by hand (or connect a Blueprint) matching the `expense-manager-staging` block in `render.yaml`: free plan, root dir `backend`, branch `staging`, **Auto-Deploy off**, build `npm install --include=dev && npm run build`, start `npm run migrate:deploy && npm run seed && npm start`. Env vars: `DATABASE_URL` (Neon staging), `JWT_SECRET` (different from prod), `JWT_EXPIRES_IN=24h`, `APP_FRONTEND_URL`, `APP_SCHEME=expensemanagerstaging://`, `APP_NAME`, `NODE_ENV=production`, `PORT=4000`, `REQUIRE_EMAIL_VERIFICATION=false`. Leave SendGrid vars **unset** so email stays log-only. Note the service id (`srv-...`) and the URL.
7. **GitHub secrets** (Settings > Secrets and variables > Actions): only `RENDER_STAGING_SERVICE_ID` is new (already created). The existing `RENDER_API_KEY` (production) and `EXPO_TOKEN` are reused. Render API keys are account-wide, so one key serves both the production and staging services; revoking or rotating it affects both.
8. **GitHub variables**: `STAGING_API_URL` (e.g. `https://<staging-host>.onrender.com/api`, with `/api`), then `STAGING_ENABLED=true` **last**.
9. **EAS**: done. `frontend/eas.json` profile `staging` sets `EXPO_PUBLIC_API_BASE_URL` to `https://expense-manager-staging.onrender.com/api`. Let EAS generate a new keystore for the `.staging` package on the first build.
10. **First enable**: merge a no-op into `staging`; confirm `deploy-staging` passes its health smoke (`GET /` on the host root, expecting 200 and `Expense Manager API running`) and migrations applied on the empty DB. Run `EAS Staging (Android)` via *Run workflow* to build the first APK; install it beside the live app and verify login, create expense, and that a verification deep link opens the staging app only.
11. Add the `hotfix` label (Issues > Labels) for the exception path. Optionally make `staging` the default branch (open question 2).

## Manual release check (after every OTA publish, staging and production)

CI proves the API URL is in the published bundle, not that the app starts. Check on a phone:

1. Install the APK for that environment (staging and production are separate apps).
2. Open it, close it fully, and reopen it twice, so the update downloads and then applies.
3. Open **About** and confirm it shows the new update ID (compare with the "Publish EAS Update" log in the workflow run). "Embedded build" means the update did not apply.

## Versioning and over-the-air updates

- `version` in `frontend/app.config.js` (same value in `frontend/package.json`) is what users see on **About**. It comes from the running bundle, so it changes with an over-the-air (OTA) update.
- `runtimeVersion` is `<major>.0.0`, so all 1.x releases reach every 1.x install over the air. **MINOR** (1.2.0): new feature, JavaScript only. **PATCH** (1.1.1): fix. **MAJOR** (2.0.0): any native change (new native library, permission, plugin, Expo SDK or React Native upgrade); it needs a new APK, and older installs stop receiving updates.
- **About > Release** shows the publish or build date and short commit. Local runs show "Local build". **Build** (the APK's `versionCode`) is shown only while the app runs its built-in bundle.
- CI (`version-guard.yml`, `scripts/version-guard.js`) fails a PR into `staging` or `master` that makes a native change without a MAJOR bump, and a PR into `master` that changes frontend app code without a higher version.
- **The guard cannot see every native change.** It checks runtime dependencies in `package.json` (new ones, and minor/major changes of Expo and React Native packages), the resolved app config, and `frontend/android`, `ios`, `plugins` and Google service files. It does not see native changes in lock-file-only or patch updates, `eas.json` build settings, or icon and splash images (those need a new APK to appear but do not break updates; the staging build does watch them). A reviewer still has to judge. A new JavaScript-only dependency is flagged until it is added to `JS_ONLY` in the script.
- When you make `version-guard` a required check, also turn on **Require branches to be up to date before merging**. It compares with the base branch as it was when the check ran, so a stale pass could let two PRs merge with the same version.
- The staging pipeline builds an APK only when the same detection finds a native change, the MAJOR version changes, a staging icon or splash image changes, or the `staging` build settings in `eas.json` (other than `env`) change. Minor bumps and JavaScript changes publish over the air only. Because of the limits above it can miss a native change, and it does not retry a failed build. If detection itself errors, it warns and publishes over the air only. In those cases use *Run workflow* with **build** ticked.

## Migrations and backups

Staging runs `migrate:deploy && seed && start`, the same as production, to rehearse migrations. `prisma/seed.ts` is idempotent (upserts currencies/categories only) and seeds no users, so it holds no real or real-looking data. Before promoting a PR that contains a migration, take a `pg_dump` of the production Neon DB (manual). Use expand/contract for destructive changes, since the live app keeps talking to the production DB while new code is tested on staging. A code rollback does not roll back migrations.

## Rollback

- Staging backend: Render dashboard rollback, or revert on `staging`. DB: reset/recreate the Neon staging DB.
- Production backend: Render dashboard rollback to the previous deploy.
- Staging app: `eas update:republish` the previous update on branch `staging`; uninstalling does not affect the live app (different package).
- Never run `prisma migrate reset` against the production URL.

## Notes

- The smoke job polls the host root (`STAGING_API_URL` minus `/api`, via `scripts/staging-health-url.js`). `/api/internal/*` is only mounted when `NODE_ENV !== 'production'` and `ENABLE_INTERNAL_ROUTES=true`, so it is a 404 on staging.
- The prerelease GitHub Release (`staging-YYYYMMDD-<sha7>`) and job summary use `node scripts/eas-release-notes.js --list <before> <head>`. Promotion PRs use `.github/PULL_REQUEST_TEMPLATE/promotion.md` (append `?template=promotion.md` to the compare URL).
- The master-side release (`vYYYY.MM.DD-N` GitHub Release) from the plan's phase 4 is not implemented here.

## Client-IP diagnostics (temporary)

To see how the client IP reaches the app behind Cloudflare + Render (e.g. the IP login limiter not blocking): in Render, Environment, add `LOG_CLIENT_IP_DIAGNOSTICS=true` and restart. Each `POST /api/auth/login` and `/signup` then prints one `[CLIENT_IP_DIAG]` JSON line in Logs with `ip`, `ips`, `xForwardedFor`, `cfConnectingIp`, `xRealIp`, `trustProxy` and `remoteAddress` (header values cut at 200 chars; no bodies, emails, tokens or cookies). Compare `ip` with the real client address to pick the right `TRUST_PROXY` hop count. When done, delete the variable (or set it to anything but `true`) and restart. It is off by default and is not in `render.yaml`.

## Production deploy verification (`PROD_API_URL`)

The `deploy-backend` job (push to `master`) now uses the same logic as staging
(`scripts/render-deploy-verify.sh`): it triggers the Render deploy, polls it until
`live` (fails on `build_failed`, `update_failed`, `pre_deploy_failed`, `canceled`,
`deactivated`, or after ~20 min), then smoke-tests the host root for
`Expense Manager API running` (10 tries, 15 s apart).

Set repository variable `PROD_API_URL` (Settings > Secrets and variables > Actions >
Variables) to `https://expense-manager-udoo.onrender.com/api`. If it is unset, the
health check is skipped with a `::warning::` and the job still passes; the wait-for-live
step always runs.

## Rate limiting and client IP

- Login limiter (`RATE_LIMIT_LOGIN_*`, default 30 failed logins / 15 min per IP) counts only failed logins; successful logins never consume it. The per-account lockout is the primary brute-force control. Other limiters count every request.
- Client IP = Express `req.ip` from `TRUST_PROXY` hops (validated 0-10; staging currently `2`). `CLIENT_IP_SOURCE=cf-connecting-ip` opts in to Cloudflare's header and is safe only if the origin is reachable solely through Cloudflare. Pick values from measured data (env-gated client-IP diagnostic logging, `middlewares/clientIpDiagnostics.ts`), not guesses.
- The store is in memory: counters reset on restart, deploy or free-tier sleep. Move it to Redis before running more than one instance.
