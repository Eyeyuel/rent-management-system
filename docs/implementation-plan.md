# Rent Management System — Phase-by-Phase Initialization & Build Plan

**Reference Architecture:** [architecture.md](./architecture.md)  
**Working Rule:** Execute **one phase at a time**. At the end of each phase, run and review every verification check together before moving to the next phase.

---

## Overview of Phases

| Phase       | Focus                                        | Gate / What It Proves                                                                                                              |
| ----------- | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 1** | Root Monorepo, Tooling & Shared Packages     | `pnpm` workspace, TypeScript, ESLint/Prettier, and dual ESM/CJS shared packages compile cleanly.                                   |
| **Phase 2** | NestJS Backend Foundation & Security         | Backend boots on `127.0.0.1:0`, validates `X-App-Token` + Zod, logs via Pino, and handles IPC lifecycle.                           |
| **Phase 3** | React + Vite + MUI Frontend Foundation       | MUI theme, `HashRouter`, TanStack Query, Zustand, and Motion render cleanly with `base: './'`.                                     |
| **Phase 4** | Electron Shell & Full Dev Integration        | `pnpm dev` launches Electron → NestJS → React end-to-end with zero orphan processes on exit.                                       |
| **Phase 5** | SQLite + Prisma + Auth Onboarding            | `%APPDATA%` DB, PRAGMAs (`WAL`, `foreign_keys`, `busy_timeout`), `connection_limit=1`, migrations, and first-run Admin login work. |
| **Phase 6** | Document Generation & Local Files PoC        | Sample Excel (`ExcelJS`), Word (`docx`), and PDF (`printToPDF()`) files export and open locally.                                   |
| **Phase 7** | Windows Packaging, CI & Upgrade Verification | Real Windows `Setup.exe` installs, runs Prisma migrations, and preserves `app.db` across v1 → v2 updates.                          |
| **Phase 8** | Full Application Domain Modules              | Auth/Audit, Buildings/Rooms, Tenants/Leases, Financial Ledger, Accountant Reports, and Backup/Restore.                             |

---

## Phase 1 — Root Monorepo, Tooling & Shared Packages

### Goal

Establish the `pnpm` workspace monorepo, TypeScript base configuration, code quality tooling, and shared packages built so both NestJS (CommonJS/Node) and Vite (ESM) can import them cleanly.

### Deliverables

- **Git & Root Configs:**
  - Initialize Git (`git init`) and `.gitignore` (`node_modules`, `dist`, `release`, `*.db`, `*.db-wal`, `*.db-shm`, `.env`, coverage).
  - `pnpm-workspace.yaml` (`apps/*`, `packages/*`).
  - `.npmrc` (initial pnpm config; `node-linker=hoisted` documented and ready for Phase 7 packaging tests).
  - `tsconfig.base.json` (strict TS compiler options).
  - Root `package.json`:
    - Unified scripts: `dev`, `build`, `lint`, `format`, `typecheck`, `test`, `prisma:generate`, `prisma:migrate`.
    - `pnpm.onlyBuiltDependencies` allowing postinstall scripts for `electron`, `esbuild`, `prisma`, and `@prisma/engines` (required for `pnpm 10`).
  - Root ESLint (flat config) + Prettier (`.prettierrc`, `.prettierignore`).
- **Shared Packages (`packages/`):**
  - Build setup via `tsup` generating `.cjs`, `.mjs`, and `.d.ts` outputs:
    - `packages/shared-types`: `UserRole` (`ADMIN`, `ACCOUNTANT`, `STAFF`), API response types, health payload types, Electron preload bridge contract.
    - `packages/shared-validation`: `zod` schemas (health, initial auth/admin setup DTOs) shared by React Hook Form and NestJS.
    - `packages/shared-utils`: `date-fns`-based date/currency formatting utilities.
    - `packages/shared-config`: shared app metadata (`APP_NAME = 'Rent Management System'`), `userData` subdirectory names (`database`, `documents`, `exports`, `backups`, `logs`).

### Phase 1 Verification Checklist

- [ ] `pnpm install` completes with zero peer/workspace errors.
- [ ] `pnpm -r build` compiles all 4 `packages/shared-*` packages (producing `.cjs`, `.mjs`, and `.d.ts`).
- [ ] `pnpm typecheck` and `pnpm lint` pass with zero errors.

---

## Phase 2 — NestJS Backend Foundation (`apps/backend`)

### Goal

Set up the modular NestJS backend with dynamic localhost binding, CORS rules, per-launch `X-App-Token` guard, Zod validation, structured Pino logging, IPC readiness/shutdown hooks, and Vitest.

### Deliverables

- **Packages:** `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express`, `reflect-metadata`, `rxjs`, `nestjs-zod`, `zod`, `nestjs-pino`, `pino`, `pino-pretty` (dev), `date-fns`, `vitest`.
- **Directory Structure:**
  - `src/config/` (reads `PORT`, `USER_DATA_PATH`, `DATABASE_URL`, `API_TOKEN`, `LOG_DIR`).
  - `src/common/` (`AppTokenGuard` validating `X-App-Token`, global `ZodValidationPipe`, exception filter).
  - `src/modules/health/` (`GET /health` returning service status + uptime).
  - `src/database/prisma/`, `src/database/sqlite/`, `src/services/`, `src/utils/` (placeholders ready for Phases 5–6).
  - `src/main.ts`:
    - Binds strictly to `127.0.0.1:0` (or configured dev port).
    - Configures CORS for `http://localhost:5173` (dev) and `file://` / `null` origin (packaged Electron).
    - Sends `{ type: 'ready', port }` over Node IPC (`process.send`) when listening.
    - Handles graceful `await app.close()` on `shutdown` IPC message / `SIGINT` / `SIGTERM`.
    - Registers `process.on('disconnect')` orphan-process watchdog so NestJS exits automatically if Electron dies unexpectedly.
- **Tests:** Initial Vitest unit/integration test for `HealthController` and `AppTokenGuard`.

### Phase 2 Verification Checklist

- [ ] `pnpm --filter @rent/backend build` compiles cleanly.
- [ ] `pnpm --filter @rent/backend test` passes Vitest tests.
- [ ] Starting backend standalone binds to `127.0.0.1`, returns `200` on `GET /health` with valid `X-App-Token`, rejects requests missing `X-App-Token`, and logs structured Pino output.

---

## Phase 3 — Frontend Foundation (`apps/frontend`)

### Goal

Set up the React + Vite + TypeScript frontend using MUI's custom styling system, `HashRouter`, TanStack Query/Table, React Hook Form + Zod, Zustand, and Motion—ready for Electron `file://` loading.

### Deliverables

- **Packages:** `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `@mui/material`, `@emotion/react`, `@emotion/styled`, `@mui/icons-material`, `motion`, `react-router-dom`, `react-hook-form`, `@hookform/resolvers`, `zod`, `@tanstack/react-query`, `@tanstack/react-table`, `zustand`, `date-fns`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`.
- **Configuration:**
  - `vite.config.ts` with `base: './'` (critical for Electron production `file://` paths).
- **Directory Structure:**
  - `src/theme/`: Custom MUI theme (centralized color tokens, typography, spacing, light/dark mode toggle).
  - `src/components/`: Reusable UI primitives (loading state, empty state, error state, dialogs, drawers, toast/notification provider).
  - `src/app/`: Root providers (`ThemeProvider`, `QueryClientProvider`, `HashRouter`).
  - `src/layouts/`: App shell layout skeleton.
  - `src/services/`: Typed API client reading `{ apiBaseUrl, apiToken }` from `window.desktopApi` (with dev fallback) and attaching `X-App-Token` + `Authorization: Bearer ...`.
  - `src/stores/`: Zustand client/session store.
  - `src/pages/`: Initial System Health / PoC status page using TanStack Query + Motion.
  - `src/features/`, `src/hooks/`, `src/utils/`.
- **Tests:** Initial React Testing Library smoke test verifying theme + health page rendering.

### Phase 3 Verification Checklist

- [ ] `pnpm --filter @rent/frontend build` outputs `dist/` with relative `./` asset paths.
- [ ] `pnpm --filter @rent/frontend test` passes component tests.
- [ ] `pnpm --filter @rent/frontend dev` renders the MUI light/dark themed shell in browser with zero console errors.

---

## Phase 4 — Electron Desktop Shell & Lifecycle Integration (`apps/desktop`)

### Goal

Connect Electron, React, and NestJS into a single desktop application with strict security settings, reliable startup handshake, and crash-safe shutdown.

### Deliverables

- **Packages:** `electron`, `electron-builder`, `tsup`, `concurrently`, `wait-on` (for unified dev workflow).
- **Directory Structure (`src/`):**
  - `src/main/lifecycle/`: `app.requestSingleInstanceLock()`, `userData` directory initializer (`database/`, `documents/`, `exports/`, `backups/`, `logs/`), startup/quit lifecycle hooks.
  - `src/main/backend/`:
    - Generates per-launch random `API_TOKEN` via `crypto.randomBytes(32).toString('hex')`.
    - Spawns NestJS in dev (compiled/watched JS or Node/tsx) and in prod (`process.execPath` with `ELECTRON_RUN_AS_NODE=1`—verifying `RunAsNode` fuse compatibility, with `utilityProcess.fork()` noted as fallback).
    - Waits for IPC `ready` message + `GET /health` check with startup timeout & friendly error dialog.
    - Sends `shutdown` IPC message on `before-quit` with forced `child.kill()` fallback timeout.
  - `src/main/windows/`: `BrowserWindow` with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `preload`, plus `will-navigate` and `setWindowOpenHandler` security guards.
  - `src/main/ipc/`: Validated IPC handlers (`desktop:get-config`, native open/save file dialogs).
  - `src/preload/index.ts`: Minimal `contextBridge.exposeInMainWorld('desktopApi', ...)` with zero Node.js imports.
  - `resources/`: App icon placeholder & installer assets.
- **Root Dev Script:** `pnpm dev` starts Vite, builds/watches shared packages & backend, and launches Electron.

### Phase 4 Verification Checklist

- [ ] `pnpm dev` launches the Electron desktop window automatically.
- [ ] Frontend displays live `200 OK` status from the NestJS backend running on a dynamic `127.0.0.1` port.
- [ ] Launching a second Electron instance focuses the existing window instead of opening a duplicate.
- [ ] Closing Electron cleanly terminates the NestJS child process (verified via process check—no lingering Node/NestJS process).
- [ ] `%APPDATA%` / `userData` folders (`database/`, `documents/`, `exports/`, `backups/`, `logs/`) are created automatically on startup.

---

## Phase 5 — SQLite + Prisma Integration & Local Auth PoC

### Goal

Wire up Prisma `6.x` + SQLite in the `userData` directory with strict PRAGMAs, single-connection pooling, official migrations, automatic pre-migration backups, and the first-run Admin onboarding + login flow.

### Deliverables

- **Packages:** `prisma@^6`, `@prisma/client@^6` (and `@rent/shared-validation` auth schemas).
- **Prisma Setup (`prisma/`):**
  - `prisma/schema.prisma` (`provider = "sqlite"`, `binaryTargets = ["native", "windows"]`).
  - Starter models: `User` (`id`, `username`, `fullName`, `passwordHash`, `passwordSalt`, `role`, `isActive`, timestamps), `Session`, `SystemSetting`, `AuditLog` starter.
  - Run `prisma migrate dev --name init` to generate initial SQL migration in `prisma/migrations/`.
- **Backend Database Layer (`apps/backend/src/database/`):**
  - `sqlite/`: Enforces `PRAGMA journal_mode = WAL;`, `PRAGMA foreign_keys = ON;`, `PRAGMA busy_timeout = 5000;` on connection, using `DATABASE_URL` with `?connection_limit=1`.
  - `prisma/`: `PrismaService` + startup migration service that creates a timestamped copy backup of `app.db` in `backups/` (when `app.db` already exists) before running `prisma migrate deploy`.
- **Auth PoC (`apps/backend/src/modules/auth/` + `apps/frontend/src/features/auth/`):**
  - Password hashing using Node.js `crypto.scrypt` + per-user random salt (`crypto.timingSafeEqual` verification).
  - First-run onboarding: when `User` count is `0`, UI presents **Create First Admin Account** instead of any hardcoded password.
  - Local login issuing `Bearer` session token + protected route guard + logout.

### Phase 5 Verification Checklist

- [ ] `app.db` is created inside `userData/database/` (never inside the repo/install dir).
- [ ] SQLite verifies `WAL` mode, `foreign_keys = 1`, and `busy_timeout = 5000`.
- [ ] First launch prompts to create the Admin account; subsequent launches prompt to log in.
- [ ] Logging in issues a valid session and persists across backend/app restarts.
- [ ] Vitest tests verify `crypto.scrypt` hashing, auth guards, and Prisma SQLite CRUD + foreign-key enforcement.

---

## Phase 6 — Document Generation & Local File Operations PoC

### Goal

Prove Excel, Word, PDF, and local file operations end-to-end while keeping database transactions short and report queries decoupled from rendering.

### Deliverables

- **Packages:** `exceljs`, `docx`, `file-type` _(keeping `Sharp`, `SheetJS`, `PDFKit`, `Puppeteer`, and `pdf-lib` excluded/deferred)_.
- **Backend Report Services (`apps/backend/src/services/` & `modules/reports/`):**
  - Sample **ExcelJS** `.xlsx` generator (styled table + formula) and `.xlsx` reader test.
  - Sample **docx** `.docx` generator (heading, table, formatted text).
- **Desktop PDF & File IPC (`apps/desktop/src/main/ipc/`):**
  - Hidden `BrowserWindow` HTML-to-PDF service (`did-finish-load` → `webContents.printToPDF()`) saving to `exports/` or user-chosen path via `dialog.showSaveDialog()`.
  - Safe "Open containing folder / open file" action (`shell.openPath`).
- **Frontend Test Triggers:** Temporary PoC export buttons in UI to generate & open sample Excel, Word, and PDF files.

### Phase 6 Verification Checklist

- [ ] Clicking "Export Sample Excel" creates a valid `.xlsx` with styles & formulas that opens cleanly in LibreOffice/Excel.
- [ ] Clicking "Export Sample Word" creates a valid `.docx` that opens cleanly in LibreOffice/Word.
- [ ] Clicking "Export Sample PDF" renders HTML/CSS via hidden `BrowserWindow` + `printToPDF()` with no app sidebar chrome.
- [ ] DB read queries complete and close before document generation runs.

---

## Phase 7 — Windows Packaging (`electron-builder`), CI & Upgrade Testing

### Goal

Validate the full packaged Windows installer (`Setup.exe`), Prisma native engine unpacking, `pnpm` dependency resolution, and v1 → v2 database upgrade preservation on a real Windows environment **before** building domain features.

### Deliverables

- **Packaging (`apps/desktop/electron-builder.yml`):**
  - NSIS target (`Setup.exe`), Desktop shortcut, Start Menu shortcut, app icon, per-machine/per-user install rules that preserve `%APPDATA%/RentManagementSystem/`.
  - Bundle frontend `dist/`, compiled backend `dist/` + production dependencies, `prisma/schema.prisma`, `prisma/migrations/`, and Prisma CLI/engines via `extraResources` + `asarUnpack` (for `*.dll.node` / Prisma binaries).
  - Test `.npmrc` (`node-linker=hoisted` if needed for `electron-builder` + `pnpm` workspace resolution).
- **CI & E2E (`.github/workflows/ci-windows.yml`):**
  - GitHub Actions workflow running on `windows-latest`: `pnpm install`, lint, typecheck, Vitest, Playwright Electron smoke test, and building `Setup.exe`.
- **Documentation (`docs/release-and-updates.md`):**
  - Client manual upgrade guide (backup first, close app, run new `Setup.exe`), plus note on Windows SmartScreen behavior if `.exe` is unsigned.

### Phase 7 Verification Checklist

- [ ] GitHub Actions `windows-latest` (or Windows PC) builds `Setup.exe` cleanly.
- [ ] Installing `v0.1.0 Setup.exe` on a clean Windows machine launches without Node.js/pnpm installed, creates `app.db` in `%APPDATA%`, and creates the Admin user.
- [ ] Closing the app leaves zero orphan backend processes (verified in Windows Task Manager).
- [ ] Building `v0.2.0 Setup.exe` with a test schema migration and installing it over `v0.1.0`:
  - Automatically creates a pre-migration backup in `backups/`.
  - Applies migration via `prisma migrate deploy`.
  - Preserves all `v0.1.0` data intact.
- [ ] Playwright E2E smoke test passes.

---

## Phase 8 — Full Application Implementation (Domain Modules)

Once Phases 1–7 pass all verification gates, build out the full Rent Management System module-by-module (each with shared Zod schemas, NestJS services/tests, MUI + TanStack Table/Form UI, and audit logging):

1. **Auth, Staff Roles & Audit History:** Role-based access (`ADMIN`, `ACCOUNTANT`, `STAFF`), user management, session management, immutable `AuditLog` viewer.
2. **Buildings & Rooms:** Support ~10 buildings × 200+ rooms, floors, room types/rates, status (`VACANT`, `OCCUPIED`, `MAINTENANCE`), soft deletes, searchable/paginated TanStack Table views.
3. **Tenants & Leases (Rental Agreements):** Tenant profiles & attachments (`documents/`), lease terms, deposits, rent schedules, renewals/terminations, historical preservation.
4. **Financial Ledger, Payments & Expenses:** Monthly rent charges, payments, expenses, append-only ledger (corrections via void/reversal/adjustment entries only—never mutating/deleting historical payments), receipt printing.
5. **Accountant & Management Reports:** Rent collection summaries, overdue/outstanding balances, building occupancy, expense statements, tenant rosters, formal Word notices/agreements, ExcelJS workbooks, and `printToPDF()` printable statements.
6. **Backup & Restore UI:** One-click `VACUUM INTO` hot SQLite backup to USB/external folder, plus safe restore workflow (automatically snapshotting current `app.db` first).
7. **Future-Ready Notifications Boundary (Optional):** Isolated notification service interface for future SMS/email adapters without affecting offline operation.
