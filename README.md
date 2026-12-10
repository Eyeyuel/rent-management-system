# Rent Management System

[![Windows CI & Installer Build](https://github.com/Eyeyuel/rent-management-system/actions/workflows/ci-windows.yml/badge.svg?branch=main)](https://github.com/Eyeyuel/rent-management-system/actions/workflows/ci-windows.yml)

An offline-first desktop application built for a single administrator to manage rental buildings, rooms, tenants, leases, invoicing, payments, expenses, and financial reports — with no cloud server or internet connection required.

---

## Key Features

- **Buildings & Rooms:** Manage multiple buildings from one workspace, track floors, room sizes (`m²`), occupancy status, and unit rates.
- **Tenants & Leases:** Store tenant profiles and documents, generate recurring payment schedules, manage renewals, and track litigation status.
- **Billing, Taxes & Utilities:** Create monthly or multi-month invoices with automatic 15% VAT, Withholding Tax (WHT), fixed or per-`m²` utilities, and late-fee review prompts.
- **Payments & Expenses:** Record rent payments, security deposits, reversals, and categorized operating expenses.
- **Charts, Calendars & Exports:** View interactive financial and occupancy charts, work in Gregorian (`GC`) and Ethiopian (`EC`) calendars, and export **Excel (`.xlsx`)**, **Word (`.docx`)**, and **PDF** reports in **English**, **Amharic**, and **Tigrigna**.
- **Offline Storage & Backups:** Stores data locally in SQLite with automatic pre-migration snapshots and one-click backup/restore.

---

## Tech Stack & Tooling

| Workspace / Area                  | Frameworks, Libraries & Tools                                                                                                                                                                                                                                                                                                                                |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Monorepo & Dev Runner**         | `pnpm` Workspaces (`pnpm@10.17.1`), Node.js (`>=20`), `tsup`, `concurrently`, `wait-on`                                                                                                                                                                                                                                                                      |
| **Desktop (`@rent/desktop`)**     | Electron `45`, `electron-builder` (Windows NSIS `Setup.exe` & Linux directory builds), Playwright, Vitest                                                                                                                                                                                                                                                    |
| **Frontend (`@rent/frontend`)**   | React `19`, Vite `8`, TypeScript, Material UI (`@mui/material`, `@mui/icons-material`, `@mui/x-charts`), Emotion, `motion`, React Router `7`, TanStack Query & Table, Zustand, React Hook Form + `@hookform/resolvers`, `i18next` / `react-i18next`, bundled offline fonts (`@fontsource/inter`, `@fontsource/noto-sans-ethiopic`), `jsdom`, Testing Library |
| **Backend (`@rent/backend`)**     | NestJS `12` (`@nestjs/platform-express`), `nestjs-zod`, `nestjs-pino` / `pino` / `pino-pretty`, `rxjs`, `exceljs`, `docx`, `file-type`, Supertest, Vitest (`@vitest/coverage-v8`)                                                                                                                                                                            |
| **Database (`prisma/`)**          | SQLite + Prisma `6` (`prisma`, `@prisma/client`)                                                                                                                                                                                                                                                                                                             |
| **Shared Packages (`packages/`)** | `@rent/shared-config`, `@rent/shared-types`, `@rent/shared-utils` (`kenat` Ethiopian calendar, `date-fns`), `@rent/shared-validation` (`zod`)                                                                                                                                                                                                                |
| **Code Quality**                  | ESLint `10` (`typescript-eslint`, `eslint-config-prettier`), `oxlint` (`oxlint-tsgolint` type-aware on backend), Prettier `3`                                                                                                                                                                                                                                |

---

## Project Structure

```text
rent-management-system/
├── apps/
│   ├── frontend/          # React + Material UI desktop interface
│   ├── backend/           # Local NestJS API & Excel/Word/PDF document generators
│   └── desktop/           # Electron main/preload host & NSIS/dir packager
├── packages/
│   ├── shared-config/     # Shared API headers & supported languages (en, am, ti)
│   ├── shared-types/      # Shared TypeScript interfaces & domain enums
│   ├── shared-utils/      # Integer-cent money math, billing schedules & Ethiopian calendar helpers
│   └── shared-validation/ # Shared Zod validation schemas
├── prisma/                # SQLite schema & versioned migrations
├── docs/                  # Architecture & release/upgrade guides
└── .github/workflows/     # Windows CI & installer build workflow
```

---

## Quick Start (Clone & Run)

### Prerequisites

- **Node.js** `>= 20` (CI runs Node `22`)
- **pnpm** `>= 10` (`pnpm@10.17.1` configured in root `package.json`)
- **Git**

### Clone & Launch

```bash
# 1. Clone the repository
git clone https://github.com/Eyeyuel/rent-management-system.git
cd rent-management-system

# 2. Install all workspace dependencies
pnpm install

# 3. Generate the Prisma client
pnpm prisma:generate

# 4. Build shared packages and launch the desktop app in development mode
pnpm dev
```

`pnpm dev` builds `./packages/*`, clears stale outputs, starts the Vite dev server, NestJS watcher, and Electron watch build, and launches the Electron window automatically. No `.env` file is needed for desktop development — Electron creates an ephemeral port, API token, and local SQLite database path on startup.

- **Empty start:** Launching without seeding opens the **Setup Admin** screen to create your local admin login.
- **Optional demo data:** Populate 24 months of sample buildings, rooms, tenants, leases, invoices, payments, and expenses:

  ```bash
  pnpm db:seed        # Seeds demo records (admin login: admin / adminadmin)
  pnpm db:seed:reset  # Resets and re-seeds the demo database
  ```

---

## Commands Reference

### Workspace & Database

| Command                               | Description                                                               |
| ------------------------------------- | ------------------------------------------------------------------------- |
| `pnpm dev`                            | Build shared packages and run frontend, backend, and Electron in dev mode |
| `pnpm build`                          | Build all packages and apps across the monorepo                           |
| `pnpm --filter "./packages/*" build`  | Build only shared workspace packages (`shared-*`)                         |
| `pnpm typecheck`                      | Run TypeScript checks across all packages and apps                        |
| `pnpm lint`                           | Run root ESLint checks                                                    |
| `pnpm format` / `pnpm format:check`   | Format or verify Prettier style across the repository                     |
| `pnpm test`                           | Run Vitest unit/integration tests across all workspace packages           |
| `pnpm prisma:generate`                | Regenerate Prisma Client from `prisma/schema.prisma`                      |
| `pnpm prisma:migrate`                 | Create and apply a Prisma development migration                           |
| `pnpm db:seed` / `pnpm db:seed:reset` | Seed or reset local SQLite demo data                                      |

### Per-App Development, Testing & Packaging

| Command                                                    | Description                                                      |
| ---------------------------------------------------------- | ---------------------------------------------------------------- |
| `pnpm --filter @rent/frontend dev`                         | Run Vite frontend dev server standalone                          |
| `pnpm --filter @rent/frontend lint` / `typecheck` / `test` | Lint (`oxlint`), typecheck, or run frontend Vitest suite         |
| `pnpm --filter @rent/backend start:dev` / `start:prod`     | Run NestJS backend in watch or production mode                   |
| `pnpm --filter @rent/backend lint` / `typecheck` / `test`  | Run type-aware `oxlint`, typecheck, or backend unit tests        |
| `pnpm --filter @rent/backend test:cov`                     | Run backend unit tests with V8 coverage                          |
| `pnpm --filter @rent/backend test:e2e`                     | Run backend SQLite end-to-end tests                              |
| `pnpm --filter @rent/desktop start` / `typecheck` / `test` | Launch built Electron app, typecheck, or run desktop main tests  |
| `pnpm --filter @rent/desktop package:dir`                  | Package unpacked desktop directory build (Linux/local dir check) |
| `pnpm --filter @rent/desktop package:win`                  | Build the Windows NSIS installer (`Setup.exe`)                   |
| `pnpm --filter @rent/desktop test:e2e`                     | Run Playwright E2E smoke & upgrade tests on packaged Electron    |

---

## Data Storage & Docs

- **Local Storage Paths:** Electron keeps `app.db`, uploaded documents, generated exports, DB backups, and logs outside the app install folder:
  - **Windows:** `%APPDATA%\Rent Management System\`
  - **Linux:** `~/.config/Rent Management System/`
- **Environment Reference:** See [.env.example](./.env.example) if running `@rent/backend` standalone outside Electron.
- **Additional Documentation:**
  - [Architecture & Stack Specification](./docs/architecture.md)
  - [Release, Windows Packaging & Upgrade Guide](./docs/release-and-updates.md)
