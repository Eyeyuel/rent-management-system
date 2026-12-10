# Rent Management System

[![Windows CI & Installer Build](https://github.com/Eyeyuel/rent-management-system/actions/workflows/ci-windows.yml/badge.svg?branch=main)](https://github.com/Eyeyuel/rent-management-system/actions/workflows/ci-windows.yml)

An offline-first desktop application built for a single administrator to manage rental buildings, rooms, tenants, leases, invoicing, payments, expenses, and financial reports — with no cloud server or internet connection required.

---

## Key Features

- **Buildings & Rooms:** Manage multiple buildings from one workspace, track floors, room areas (`m²`), occupancy status, and unit rates.
- **Tenants & Leases:** Keep tenant records and uploaded documents, generate recurring payment schedules, handle renewals, and flag leases under litigation.
- **Billing, Taxes & Utilities:** Create monthly or multi-month invoices with automatic 15% VAT, Withholding Tax (WHT), fixed or per-`m²` utilities, and late-fee review prompts.
- **Payments & Expenses:** Record rent payments, security deposits, reversals, and categorized building operating expenses.
- **Charts, Calendars & Exports:** View interactive financial and occupancy charts, work in Gregorian (`GC`) and Ethiopian (`EC`) calendars, and export **Excel (`.xlsx`)**, **Word (`.docx`)**, and **PDF** reports in **English**, **Amharic**, and **Tigrigna**.
- **Safe Offline Storage & Backups:** Stores everything locally in SQLite with automatic pre-migration snapshots and one-click backup/restore.

---

## Tech Stack

| Layer                 | Technologies                                                                                                                                                          |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Desktop Host**      | Electron `45`, `electron-builder` (Windows NSIS `Setup.exe` & Linux directory builds), `tsup`                                                                         |
| **Frontend UI**       | React `19`, TypeScript, Vite `8`, Material UI (`@mui/material`, `@mui/x-charts`), React Router `7`, TanStack Query & Table, Zustand, React Hook Form + Zod, `i18next` |
| **Backend API**       | NestJS `12`, `nestjs-zod`, Pino logging, `exceljs`, `docx`, `file-type`                                                                                               |
| **Database**          | SQLite + Prisma `6`                                                                                                                                                   |
| **Shared Utilities**  | `kenat` (Ethiopian calendar conversion), `date-fns`, Zod `4`                                                                                                          |
| **Testing & Quality** | Vitest, Testing Library, Supertest, Playwright, ESLint, `oxlint`, Prettier                                                                                            |

---

## Project Structure

```text
rent-management-system/
├── apps/
│   ├── frontend/          # React + Material UI desktop interface
│   ├── backend/           # Local NestJS API & Excel/Word/PDF report generators
│   └── desktop/           # Electron main/preload host & Windows NSIS packager
├── packages/
│   ├── shared-config/     # API header constants and supported locales (en, am, ti)
│   ├── shared-types/      # Shared TypeScript interfaces and domain enums
│   ├── shared-utils/      # Money math, invoice schedules & Ethiopian calendar helpers
│   └── shared-validation/ # Shared Zod validation schemas
├── prisma/                # SQLite schema and versioned migrations
├── docs/                  # Architecture and release/upgrade guides
└── .github/workflows/     # Windows CI & installer build pipeline
```

---

## Quick Start (Clone & Run)

### Prerequisites

- **Node.js** `>= 20` (CI runs Node `22`)
- **pnpm** `>= 10` (`pnpm@10.17.1` configured in `package.json`)
- **Git**

### Run Locally

```bash
# 1. Clone the repository
git clone https://github.com/Eyeyuel/rent-management-system.git
cd rent-management-system

# 2. Install workspace dependencies
pnpm install

# 3. Generate the Prisma client
pnpm prisma:generate

# 4. Build shared packages and launch the desktop app in dev mode
pnpm dev
```

`pnpm dev` starts the Vite dev server, NestJS backend watcher, and Electron desktop window together. You do **not** need to configure a `.env` file for desktop development — Electron automatically assigns an ephemeral port, API token, and local SQLite database on launch.

- **Fresh start:** On first launch with an empty database, the app opens a **Setup Admin** screen so you can create your administrator account.
- **Optional sample data:** To load 24 months of demo buildings, rooms, tenants, invoices, payments, and expenses, run:

  ```bash
  pnpm db:seed        # Creates demo data (default admin login: admin / adminadmin)
  pnpm db:seed:reset  # Clears and re-seeds the local demo database
  ```

---

## Useful Commands

| Command                                   | Description                                                            |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| `pnpm dev`                                | Launch frontend, backend, and Electron desktop app in development mode |
| `pnpm build`                              | Build all shared packages and apps                                     |
| `pnpm typecheck`                          | Run TypeScript checks across the entire monorepo                       |
| `pnpm lint`                               | Run root ESLint checks                                                 |
| `pnpm --filter @rent/frontend lint`       | Run frontend `oxlint` checks                                           |
| `pnpm --filter @rent/backend lint`        | Run backend type-aware `oxlint` checks                                 |
| `pnpm format:check`                       | Check Prettier formatting across the workspace                         |
| `pnpm test`                               | Run unit and integration test suites across workspace packages         |
| `pnpm --filter @rent/backend test:e2e`    | Run backend SQLite end-to-end tests                                    |
| `pnpm --filter @rent/desktop package:win` | Build the Windows NSIS installer (`Setup.exe`)                         |
| `pnpm --filter @rent/desktop test:e2e`    | Run Playwright E2E tests against the packaged Electron app             |

---

## Data Storage & Documentation

- **Local Data Location:** Electron stores the SQLite database (`app.db`), uploaded tenant documents, generated exports, backups, and runtime logs outside the app install folder:
  - **Windows:** `%APPDATA%\Rent Management System\`
  - **Linux:** `~/.config/Rent Management System/`
- **Environment Reference:** See [.env.example](./.env.example) if running `@rent/backend` standalone outside Electron.
- **More Docs:**
  - [Architecture & Stack Specification](./docs/architecture.md)
  - [Release, Windows Packaging & Upgrade Guide](./docs/release-and-updates.md)
