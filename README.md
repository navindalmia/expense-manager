# Expense Manager

A multilingual, mobile-first expense splitting app for groups. Track shared costs across trips, households, or any group — with flexible split options and automatic settlement calculations.

**Status:** v0.4.0-beta · Active development · Live on Render + Neon (see Deployment)

---

## Features

- **Group-based expense tracking** — create groups for trips, households, monthly budgets
- **Flexible splits** — equal, fixed amount per person, or percentage per person
- **Settlement calculations** — who owes whom, summarised across all group expenses
- **Email verification** — secure signup with SendGrid email + deep link confirmation (mobile deep link works; web `/verify-email` link is currently broken, see ROADMAP.md Phase 4/5d)
- **Multilingual** — English and French (EN/FR) throughout backend and frontend
- **Multi-currency** — ISO 4217 currency support per group

---

## Testing a build (testers start here)

New builds go to a **staging** app and server first. Read the **[tester guide](docs/testing/tester-guide.md)**, then pick the newest **Pre-release** on the **[Releases page](https://github.com/navindalmia/expense-manager/releases)** for the install link and what to test. Known problems are tracked under the [`known-issue` label](https://github.com/navindalmia/expense-manager/issues?q=is%3Aissue+label%3Aknown-issue).

---

## Tech Stack

| Layer | Technology |
|-------|------------|
| Mobile app | React Native (Expo) · TypeScript |
| Backend API | Express 5 · TypeScript · Node.js |
| Database | PostgreSQL 17 · Prisma ORM |
| Auth | JWT · bcrypt · email verification |
| Email | SendGrid (prod) · Nodemailer/Ethereal (dev) |
| i18n | i18next (EN/FR) |
| Testing | Jest (backend) · Vitest (frontend) · Playwright (E2E) |
| Infrastructure | Docker (local DB) · Azure (planned deployment) |

---

## Project Structure

```
expense-manager/
├── backend/          # Express API (port 4000)
├── frontend/         # React Native / Expo app (port 8081)
├── maestro-flows/    # Mobile UI automation tests
│   └── visual/        # Visual-regression + a11y baselines (.yaml flow + .png baseline per screen/state) —
│                       # a UI-visible fix should add/update a baseline here alongside its functional test,
│                       # so a future change that visually re-breaks it is caught in CI, not just by a text assertion
├── PROJECT_MEMORY/   # Persistent project context and decisions
├── ROADMAP.md        # Feature roadmap and planned phases
└── docker-compose.yml
```

---

## Prerequisites

- Node.js 18+
- Docker (for local PostgreSQL)
- Expo Go app on your phone (for mobile testing)
- SendGrid account (or use Ethereal for dev email)

---

## Getting Started

### 1. Clone and install

```bash
git clone <repo-url>
cd expense-manager
npm install
cd backend && npm install
cd ../frontend && npm install
cd .. && npm run hooks:install   # git hooks (.githooks/); root `npm install` also does this via `prepare`
```

The local hooks are lightweight and STATIC only (no npm, no jest/vitest, no node_modules needed): `commit-msg` requires `fix...` commits to ADD a new `issue-<N>-*.test.ts` under a backend/frontend `regression/` directory (or carry a `Regression-Exempt: <reason>` trailer), and `pre-commit` rejects `.skip`/`.todo`/`.only` in those dirs. The regression suites themselves run ONLY in GitHub CI (`regression-gate` and `e2e-regression` jobs; the repo owner must mark them as required checks in branch protection). `npm run test:regression` runs them by hand if you want.

### 2. Start the database

```bash
docker-compose up -d
```

### 3. Configure backend environment

```bash
cd backend
cp .env.example .env.local
# Edit .env.local with your values (see backend/ENVIRONMENT_SETUP.md)
```

Key variables to set in `.env.local`:

```env
DATABASE_URL=postgresql://admin:admin123@localhost:5432/expense_db?schema=public
JWT_SECRET=<min 32 chars, random>
SENDGRID_API_KEY=<your key>        # or omit to use Ethereal in dev
APP_FRONTEND_URL=http://<your-machine-ip>:8081   # for mobile testing on same WiFi
```

### 4. Run database migrations and seed

```bash
cd backend
npm run migrate
npm run seed
```

### 5. Configure frontend environment (optional)

The Android emulator / CI default (`10.0.2.2:4000/api`) is already committed in `frontend/.env.development` — no setup needed for emulator or CI use. Only needed for a **physical device**: see [`frontend/ENVIRONMENT_SETUP.md`](frontend/ENVIRONMENT_SETUP.md).

### 6. Start the app

```bash
# From repo root — starts both backend and frontend
npm start

# Or individually:
cd backend && npm run dev      # API on http://localhost:4000
cd frontend && npm start       # Expo on http://localhost:8081
```

Scan the QR code in the Expo CLI output with **Expo Go** on your phone (must be on the same WiFi as your machine).

---

## Running Tests

```bash
# Backend (Jest)
cd backend && npm test

# Frontend (Vitest)
cd frontend && npm test -- --run

# Frontend coverage table (@vitest/coverage-v8 must stay on the same version as vitest)
cd frontend && npm run test:coverage -- --run

# TypeScript check
cd backend && npx tsc --noEmit

# E2E (Playwright)
npm run test:e2e
```

Frontend logging: use `utils/logger` (`logger.error/warn/info`), never `console.*` in app source. A static test (`noConsoleInSource`) fails the suite if the console is used outside `logger.ts`. Never log tokens, credentials or full auth error payloads.

---

## Development Workflow

This project is developed using the [Compound Engineering](https://github.com/EveryInc/compound-engineering-plugin) plugin's stages — `/ce-plan` → `/ce-work` → `/ce-code-review` → `/ce-compound`. See [`CLAUDE.md`](CLAUDE.md) → Workflow for the full process and [`PROJECT_MEMORY/`](PROJECT_MEMORY/) for current project state.

Never commit without:
- `/ce-code-review` approval
- Tests passing
- `npx tsc --noEmit` clean

---

## Environment Variables Reference

See [`backend/.env.example`](backend/.env.example) / [`backend/ENVIRONMENT_SETUP.md`](backend/ENVIRONMENT_SETUP.md) for backend setup including production/Azure deployment, and [`frontend/.env.example`](frontend/.env.example) / [`frontend/ENVIRONMENT_SETUP.md`](frontend/ENVIRONMENT_SETUP.md) for frontend setup (emulator/CI default vs. physical-device override).

Backend hardening variables (details in `backend/.env.example`): `JWT_SECRET` (required, >= 32 chars; the server refuses to start otherwise), `CORS_ORIGINS` (comma-separated allowlist), `TRUST_PROXY`, `ENABLE_INTERNAL_ROUTES` (opt-in, never in production), `RATE_LIMIT_DISABLED` and `RATE_LIMIT_<LOGIN|SIGNUP|VERIFY_EMAIL|RESEND_VERIFICATION|API>_{MAX,WINDOW_MS}`. CI/e2e jobs that start the backend set `RATE_LIMIT_DISABLED=true`.

---

## Roadmap

See [ROADMAP.md](ROADMAP.md) for the full feature roadmap including current stabilisation work (Phase 5) and planned Azure deployment (Phase 7).

---

## Deployment (current: free-tier cloud stack)

- **Backend:** [Render](https://render.com) free tier, service `expense-manager`, config in [`render.yaml`](render.yaml). Live at `https://expense-manager-udoo.onrender.com`. Sleeps after ~15min idle (30-50s cold start on next request). Deployed by the `deploy-backend` CI job on push to `master` after tests pass (Render autoDeploy is off). The start command runs `prisma migrate deploy` and the seed on every start, so migrations apply automatically. A staging environment is documented in [`docs/staging-environment.md`](docs/staging-environment.md).
- **Database:** [Neon](https://neon.tech) Postgres free tier, project "expense-manager", 0.5GB cap. Auto-suspends compute when idle; data persists. Migrations are applied automatically on each deploy (`npm run migrate:deploy` in the Render start command).
- **Mobile builds:** [EAS Build](https://docs.expo.dev/build/introduction/) (Android internal distribution, not Play Store). Config in [`frontend/eas.json`](frontend/eas.json). To build and test:
  ```
  cd frontend
  npx eas-cli build --platform android --profile preview
  ```
  EAS prints an install link when done (also at `expo.dev/accounts/navindalmia/projects/expense-manager/builds/<id>`) — open it on an Android phone to install the APK directly, no Play Store needed. The `preview` profile points at the live Render backend.
- **Email verification:** SendGrid env vars (`SENDGRID_API_KEY`, `SENDGRID_FROM_EMAIL`) are wired into `render.yaml` but **not yet set** — see [`backend/ENVIRONMENT_SETUP.md`](backend/ENVIRONMENT_SETUP.md). Until configured, verify test accounts manually via SQL in Neon's SQL Editor: `UPDATE "User" SET "emailVerified"=true WHERE email='...'`.
- **Debugging a failed EAS build:** if the dashboard just says "Unknown error", get the real log with `npx eas-cli build:view <build-id> --json` (gives a signed log URL) — see `docs/solutions/build-errors/render-eas-free-tier-deploy-setup.md` for the full troubleshooting steps (log is Brotli-compressed, needs `brotli -d`, not `gunzip`).

Azure was the original target (see ROADMAP.md Phase 7) but was deferred indefinitely 2026-08-01 in favor of this zero-spend stack.
