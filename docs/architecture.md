# Rent Management System — Technical Architecture & Stack Specification

**Document Status:** Approved in Principle (Ready for Phase 1 & PoC Validation)  
**Project Name (Working):** Rent Management System  
**Project Type:** Local Windows Desktop Application  
**Deployment Model:** 100% Offline-First, Single-Laptop Windows Installation  
**Primary Language:** TypeScript  
**Development Environments:** Linux Mint & Windows  
**Package Manager:** pnpm (Workspaces Monorepo)

---

## 1. Project Overview & Confirmed Requirements

The goal is to build a secure, offline-first **Rent Management System** that installs and runs as a standard Windows desktop application on a single laptop—with **no cloud server, no remote database, no Docker, and no internet dependency** for core operations.

### Confirmed Product Decisions

| Area                  | Decision                                                                                 | Architectural Implication                                                                                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Application Name**  | `Rent Management System` (working name)                                                  | Used across app metadata, installer branding, and Windows `userData` folder.                                                                                                             |
| **Target Scale**      | ~10 buildings × ~200 rooms (~2,000+ rooms, 2,000+ tenants, multi-year financial history) | SQLite easily handles this scale on a single machine with proper indexing and WAL mode. Tenants are domain records, not login accounts.                                                  |
| **Authentication**    | Local login required; application must be secured                                        | Hashed passwords via Node.js `crypto.scrypt` + per-user salt, local session management, and role-based permissions (`ADMIN`, `ACCOUNTANT`, `STAFF`) even if initially used by one Admin. |
| **Updates**           | Manual `.exe` installer updates (no auto-updater)                                        | Every release bundles versioned Prisma migrations, automatically backs up `app.db` before migrating, and stores all user data outside the install directory.                             |
| **Reports & Exports** | Diverse accounting & management reports (Excel, Word, PDF)                               | Decouple report data queries from document rendering so new report templates/formats can be added easily.                                                                                |
| **Connectivity**      | Fully offline; optional SMS/email features later                                         | Core features work 100% offline. Future SMS/email will live behind an optional integration layer.                                                                                        |

---

## 2. Finalized Technology Stack

### 2.1 Core Platform & Tooling

| Technology            | Role                                                                    | Notes                                                                                                  |
| --------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **Electron**          | Desktop runtime, OS integration, native dialogs, PDF printing           | Manages application windows, local NestJS lifecycle, and Windows packaging.                            |
| **React**             | Frontend UI library                                                     | Rendered inside Electron's `BrowserWindow`.                                                            |
| **Vite**              | Frontend dev server & production bundler                                | Fast HMR in dev; static bundle loaded by Electron in production.                                       |
| **TypeScript**        | Unified language across desktop, frontend, backend, and shared packages | Strict end-to-end type safety.                                                                         |
| **NestJS**            | Local backend framework & modular business logic                        | Runs locally as a managed child process controlled by Electron.                                        |
| **SQLite**            | Local embedded relational database                                      | Zero-install single-file database in Windows `%APPDATA%`.                                              |
| **Prisma**            | ORM, schema modeling, type-safe queries, migrations                     | Uses `prisma migrate dev` in dev and `prisma migrate deploy` in production (validated in Phase 5 PoC). |
| **pnpm + Workspaces** | Monorepo dependency & workspace management                              | Test `node-linker=hoisted` in `.npmrc` during packaging validation.                                    |
| **electron-builder**  | Windows NSIS (`Setup.exe`) installer & packaging                        | Configured with `asarUnpack` for Prisma native engines.                                                |

### 2.2 Frontend & UI Stack

| Package                         | Purpose                                                                             |
| ------------------------------- | ----------------------------------------------------------------------------------- |
| **MUI (Material UI)**           | Primary UI component library (`@mui/material`, `@emotion/react`, `@emotion/styled`) |
| **MUI Icons**                   | Consistent icon set (`@mui/icons-material`)                                         |
| **Motion**                      | Smooth transitions and micro-interactions                                           |
| **React Router (`HashRouter`)** | Client-side routing compatible with Electron `file://` production builds            |
| **React Hook Form**             | Form state and submission handling                                                  |
| **`@hookform/resolvers` + Zod** | Schema-driven form validation shared with the backend                               |
| **Zustand**                     | Lightweight client-side UI/session state                                            |
| **TanStack Query**              | Local API communication, caching, loading/error states                              |
| **TanStack Table**              | Data grids with sorting, filtering, and pagination (rooms, tenants, ledgers)        |
| **`date-fns`**                  | Date calculations, due dates, billing periods, formatting                           |

**Styling & Design System Policy:**

- Use **MUI's styling system and custom theme tokens** (typography, spacing, centralized colors, light/dark modes, reusable form/table/dialog/drawer/notification primitives, consistent loading/empty/error states).
- **Tailwind CSS is excluded** initially to avoid competing styling systems alongside MUI.

### 2.3 Backend Stack

| Package                     | Purpose                                                                               |
| --------------------------- | ------------------------------------------------------------------------------------- |
| **NestJS**                  | Modular domain-driven backend (Controllers, Services, DTOs, Tests)                    |
| **Prisma Client**           | Type-safe SQLite access and transactions                                              |
| **Zod + `nestjs-zod`**      | Single source of truth for validation schemas shared via `packages/shared-validation` |
| **Node.js `crypto.scrypt`** | Password hashing with unique salts (avoids native C++ `bcrypt` build issues)          |
| **Pino + `nestjs-pino`**    | Structured file & console logging (`%APPDATA%/.../logs/`)                             |
| **`date-fns`**              | Billing cycles, overdue calculations, reporting periods                               |

**Validation Policy:**

- **Zod everywhere.** `class-validator` and `class-transformer` are excluded unless a specific third-party module strictly requires them.
- Frontend validation improves UX; **backend validation in NestJS remains mandatory** as the security boundary.

### 2.4 Document Generation & File Processing

| Capability           | Chosen Tool                             | Responsibilities & Notes                                                                                                                                                                                                                                                                                                                          |
| -------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Excel (`.xlsx`)**  | **ExcelJS**                             | Both exporting styled accounting workbooks (formulas, tables, formatting) and importing `.xlsx` files. _SheetJS is excluded initially._                                                                                                                                                                                                           |
| **Word (`.docx`)**   | **docx**                                | Generating editable Word agreements, notices, and formal letters. _(If pre-designed Word templates with `{{placeholders}}` are later required, evaluate `docxtemplater` + `pizzip`.)_                                                                                                                                                             |
| **PDF**              | **Electron `webContents.printToPDF()`** | Rendering HTML/CSS invoice, receipt, and statement templates in a hidden `BrowserWindow` using Electron's built-in Chromium (`did-finish-load` → `printToPDF()` → save via `exports/` or `dialog.showSaveDialog()`). _Puppeteer and PDFKit are excluded initially; `pdf-lib` will only be added if merging or editing existing PDFs is required._ |
| **File Utilities**   | `file-type`, Node.js `fs`/`path`        | Safe file type detection and local file management.                                                                                                                                                                                                                                                                                               |
| **Image Processing** | _Deferred (**Sharp** later if needed)_  | Do not install `Sharp` initially to avoid unnecessary native `libvips` binaries until resizing/compression is actually required.                                                                                                                                                                                                                  |

**Reporting Architecture Rule:**  
Keep **report data retrieval** (NestJS query/aggregation services) strictly separate from **document rendering** (ExcelJS / `docx` / HTML-to-PDF) so accountants' report formats can evolve without rewriting business queries.

### 2.5 Development, Testing & CI Tools

| Tool                                  | Purpose                                                                                                                |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **ESLint + Prettier**                 | Linting and consistent code formatting across workspaces                                                               |
| **Vitest**                            | Unit and integration tests (backend services, shared validation, utilities)                                            |
| **React Testing Library**             | Frontend component and form tests                                                                                      |
| **Playwright**                        | End-to-end UI and Electron desktop workflow testing                                                                    |
| **Git + GitHub**                      | Version control and source hosting                                                                                     |
| **GitHub Actions (`windows-latest`)** | Automated test runs and building/verifying Windows `.exe` installers from CI (essential when developing on Linux Mint) |

### 2.6 Explicitly Excluded Technologies (Initial Version)

| Excluded Tool                               | Reason                                                                                      |
| ------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Docker / Kubernetes / Cloud Hosting**     | Single-laptop offline desktop installation.                                                 |
| **PostgreSQL / Redis**                      | SQLite + in-process memory/TanStack Query are sufficient for single-user desktop scale.     |
| **Puppeteer**                               | Electron already bundles Chromium (`webContents.printToPDF()`).                             |
| **SheetJS (`xlsx`)**                        | ExcelJS covers both `.xlsx` read/write initially without npm version/licensing caveats.     |
| **PDFKit**                                  | HTML-to-PDF via Electron covers printable reports unless pixel-drawn PDFs become necessary. |
| **Tailwind CSS**                            | Redundant alongside MUI's theming and `sx`/styled system.                                   |
| **`class-validator` / `class-transformer`** | Replaced by Zod + `nestjs-zod` for shared FE/BE validation.                                 |
| **Native `bcrypt`**                         | Replaced by Node.js built-in `crypto.scrypt`.                                               |
| **Sharp**                                   | Deferred until image manipulation is explicitly required.                                   |
| **Auto-updater (`electron-updater`)**       | Client receives manual `.exe` releases.                                                     |

---

## 3. Desktop, Process & Communication Architecture

### 3.1 High-Level Data & Control Flow

```mermaid
flowchart TD
    User["Windows User"] --> Electron["Electron Main Process"]
    Electron -->|"Loads local UI & Preload API"| React["React + Vite Frontend (Sandboxed Renderer)"]
    Electron -->|"Spawns & manages (ELECTRON_RUN_AS_NODE=1)"| Nest["NestJS Backend (127.0.0.1:0)"]
    React -->|"HTTP API + Per-Launch Auth Token"| Nest
    React -->|"IPC (File dialogs, Print to PDF)"| Electron
    Nest -->|"Prisma ORM (connection_limit=1, WAL)"| SQLite[("SQLite DB in %APPDATA%")]
    Nest -->|"ExcelJS / docx / exports"| Files["Local Documents & Backups"]
```

### 3.2 Electron ↔ NestJS Lifecycle (Start, Readiness, Shutdown)

1. **Single-Instance Lock:**  
   Electron calls `app.requestSingleInstanceLock()` on launch so opening the shortcut twice focuses the existing window instead of spawning a second NestJS instance against the same SQLite file.
2. **Backend Spawn:**  
   In production, Electron spawns the compiled NestJS entrypoint using Electron's own bundled runtime (`process.execPath` with `ELECTRON_RUN_AS_NODE=1`, verifying Electron Fuses allow `RunAsNode`—or using Electron's `utilityProcess.fork()` if `RunAsNode` fuse is ever disabled).
   - Passes `USER_DATA_PATH`, `DATABASE_URL`, `PORT=0`, and a cryptographically random per-launch `API_TOKEN` via environment/IPC.
3. **Dynamic Port & Readiness Handshake:**
   - NestJS binds strictly to `127.0.0.1` on port `0` (OS-assigned free port, avoiding port collisions).
   - Once `app.listen()` succeeds, NestJS reports `{ type: 'ready', port }` over IPC and exposes `GET /health`.
   - Electron waits for the `ready` signal (with a startup timeout and clear error dialog on crash) before exposing the main UI and passing `{ apiBaseUrl, apiToken }` safely through the restricted preload bridge.
4. **Graceful & Crash-Proof Shutdown:**
   - On `before-quit`, Electron sends a `shutdown` IPC signal so NestJS executes `await app.close()` (flushing Pino logs and closing Prisma/SQLite cleanly) before falling back to `child.kill()` after a short timeout.
   - **Orphan-Process Guard:** NestJS listens for `process.on('disconnect')` (and/or parent PID heartbeat) so if Electron crashes or is killed via Windows Task Manager, NestJS immediately closes SQLite and exits—preventing file locks during updates or uninstalls.

### 3.3 Electron Security Configuration

```typescript
webPreferences: {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  preload: preloadPath,
}
```

- **Restricted Preload:** Expose only explicit, validated `contextBridge` APIs (e.g., backend connection config, native save/open file dialogs, `printToPDF` trigger). No Node.js modules imported in the sandboxed preload.
- **Navigation Guards:** Block arbitrary navigation and external URL opening inside the app window (`will-navigate`, `setWindowOpenHandler`).
- **CORS & Local API Protection:**
  - NestJS binds only to `127.0.0.1` and explicitly allows local renderer origins (`http://localhost:5173` in dev; `file://` / `null` origin in packaged production).
  - **Two-Layer Auth:** Every API request carries the per-launch `X-App-Token` header (proving it came from this Electron instance), while protected endpoints also require a valid **user session token** (`Authorization: Bearer ...`) issued after local login.
- **First-Run Admin Onboarding:** When `User` count is `0` on a fresh laptop, show a **Create First Admin Account** setup screen instead of shipping hardcoded default passwords in source code.
- **Database Isolation:** React never touches SQLite or `fs` directly—all DB and file operations go through NestJS (except Electron-managed native dialogs and `printToPDF`).
- **Data-at-Rest Reality:** App login protects the application UI on the laptop; physical disk protection relies on the Windows user account, BitLocker full-disk encryption, and encrypted/protected backups where required.

---

## 4. Database, Storage & Data Integrity

### 4.1 Local Storage Layout (`app.getPath('userData')`)

All persistent data lives outside the installation folder (never in `Program Files`) so `.exe` upgrades or reinstalls never overwrite user data:

```text
%APPDATA%/RentManagementSystem/
├── database/
│   └── app.db               # Main SQLite database
├── documents/               # Uploaded/stored tenant & building documents
├── exports/                 # Generated Excel, Word, and PDF reports
├── backups/                 # Automatic pre-migration & manual user backups
└── logs/                    # Rotating Pino backend & desktop lifecycle logs
```

### 4.2 SQLite & Prisma Configuration

Configure SQLite for reliable desktop concurrency and relational integrity:

```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

- **Single Connection Pool (`?connection_limit=1`):** Enforce `connection_limit=1` in Prisma's SQLite `DATABASE_URL` (`file:.../app.db?connection_limit=1`) so connection-scoped settings like `PRAGMA foreign_keys = ON` stay consistent across all queries and SQLite write lock contention is minimized.
- **Short Write Transactions:** Never perform Excel/Word/PDF file generation inside a SQLite transaction. Read the required data first, close the transaction, then generate files.
- **Migrations Policy:**
  - Development: `prisma migrate dev` (all SQL migrations checked into `prisma/migrations/`).
  - Production: Test official `prisma migrate deploy` on startup in the Windows PoC (preceded by an automatic copy backup of `app.db` into `backups/`). Only consider an alternative migration runner if official tooling fails packaging verification. Never use `prisma db push` in production.

### 4.3 Domain & Financial Integrity Rules

Core planned domain modules:

- **Auth & Users:** Local accounts (`ADMIN`, `ACCOUNTANT`, `STAFF`), `scrypt` hashed passwords, session management.
- **Buildings & Rooms:** Buildings, floors, room numbers, status (vacant/occupied/maintenance), base rent rates.
- **Tenants:** Tenant profiles, contacts, IDs/attachments, active/past status (domain records, not login users).
- **Leases / Rental Agreements:** Room assignments, start/end dates, rent amounts, deposits, payment schedules, renewals.
- **Financials & Accounting:** Rent charges/invoices, payments, expenses, receipts, outstanding balances.
- **Audit History:** Immutable log of logins, lease changes, payment entries, voids, and deletions (`performedByUserId`, timestamp, entity, diff/metadata).
- **Reports & Backup/Restore:** Modular report exporters + local backup/restore tools.
- **Optional Notifications Boundary (Future):** Keep future SMS/email adapters behind an optional integration interface so core offline workflows never block on network availability.

**Key Accounting & Safety Rules:**

- **Soft Deletes:** Never hard-delete buildings, rooms, tenants, or contracts that have historical activity.
- **Append-Only Financial Ledger:** Avoid editing or deleting posted payment amounts. Handle corrections via explicit **void / reversal / adjustment** entries so accountant reports and audit logs stay accurate.
- **First-Class Backup & Restore:** Provide one-click backup export (using SQLite `VACUUM INTO '<path>'`, which is safe in WAL mode) to an external folder or USB drive, plus a safe restore workflow that snapshots the current DB first.

---

## 5. Monorepo Structure

```text
rent/ (desktop-app)
├── apps/
│   ├── desktop/                    # Electron main + preload + Windows packaging
│   │   ├── src/
│   │   │   ├── main/
│   │   │   │   ├── main.ts
│   │   │   │   ├── backend/        # NestJS spawn, health, port, shutdown watchdog
│   │   │   │   ├── lifecycle/      # Single-instance, app startup/quit hooks
│   │   │   │   ├── ipc/            # Validated IPC handlers (dialogs, printToPDF)
│   │   │   │   └── windows/        # BrowserWindow creation & security settings
│   │   │   └── preload/
│   │   │       └── index.ts        # Sandboxed contextBridge API
│   │   ├── resources/              # App icons, installer assets
│   │   ├── electron-builder.yml
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   ├── frontend/                   # React + Vite + MUI UI
│   │   ├── src/
│   │   │   ├── app/                # Providers (MUI Theme, QueryClient, HashRouter)
│   │   │   ├── components/         # Shared UI primitives
│   │   │   ├── features/           # Domain UI modules (buildings, tenants, finance, reports)
│   │   │   ├── hooks/
│   │   │   ├── layouts/
│   │   │   ├── pages/
│   │   │   ├── services/           # Typed API clients (fetch + X-App-Token/Bearer headers)
│   │   │   ├── stores/             # Zustand client state
│   │   │   ├── theme/              # MUI palette, typography, light/dark tokens
│   │   │   └── utils/
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── backend/                    # NestJS local API & business logic
│       ├── src/
│       │   ├── modules/            # auth, buildings, rooms, tenants, leases, payments, reports, audit, backup
│       │   ├── database/
│       │   │   ├── prisma/         # PrismaService, startup migration hook
│       │   │   └── sqlite/         # PRAGMA setup (WAL, foreign_keys, busy_timeout)
│       │   ├── common/             # Guards, Zod validation pipes, filters
│       │   ├── config/             # Env/userData path configuration
│       │   ├── services/           # Shared backend services (ExcelJS, docx)
│       │   ├── utils/
│       │   └── main.ts             # 127.0.0.1:0 listener, CORS, IPC ready/disconnect hooks
│       ├── test/
│       ├── package.json
│       └── tsconfig.json
│
├── packages/
│   ├── shared-types/               # Shared TS interfaces & enums
│   ├── shared-validation/          # Shared Zod schemas (FE forms + BE DTOs)
│   ├── shared-utils/               # Currency, date, formatting helpers
│   └── shared-config/              # Shared ESLint / TS / constants
│
├── prisma/
│   ├── schema.prisma               # Single Prisma schema (binaryTargets incl. windows)
│   └── migrations/                 # Version-controlled SQL migrations
│
├── docs/                           # Architecture, DB design, release & update guides
├── .github/workflows/              # CI tests + Windows installer build (windows-latest)
├── .npmrc                          # Package manager config (test node-linker=hoisted)
├── .gitignore
├── package.json
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

---

## 6. Phased Implementation Plan (PoC First)

Validate packaging and runtime integration **before** building full domain features:

1. **Phase 1 — Monorepo Foundation:**  
   Initialize `pnpm` workspaces, `tsconfig.base.json`, ESLint/Prettier, `apps/desktop`, `apps/frontend` (Vite + React + MUI + HashRouter), `apps/backend` (NestJS + Pino + `nestjs-zod`), and `packages/shared-*`.
2. **Phase 2 — Electron ↔ NestJS Lifecycle:**  
   Implement single-instance lock, spawning NestJS via Electron runtime on `127.0.0.1:0`, per-launch `API_TOKEN`, IPC readiness handshake, `before-quit` graceful close, and orphan-process guard.
3. **Phase 3 — SQLite + Prisma Integration:**  
   Configure `%APPDATA%` paths, `connection_limit=1`, WAL/foreign-keys/busy-timeout PRAGMAs, initial schema + migration, and automatic pre-migration backup.
4. **Phase 4 — Document Generation PoC:**  
   Verify one sample **ExcelJS** export, one **docx** export, and one **Electron `printToPDF()`** export saved to `exports/` and opened locally.
5. **Phase 5 — Windows Installer Verification:**  
   Build NSIS `Setup.exe` via `electron-builder` (Desktop & Start Menu shortcuts, app icon, `extraResources` / `asarUnpack` for `prisma/` + Windows native engines) locally on Windows or via GitHub Actions `windows-latest`. Install on a real Windows machine, test `prisma migrate deploy` on a v1 → v2 upgrade, verify `app.db` survives updates/uninstalls cleanly, document the client manual update procedure in `docs/`, and note Windows SmartScreen behavior if the `.exe` is unsigned.
6. **Phase 6 — Full Application Development:**  
   Implement first-run Admin onboarding, authentication/roles, Buildings & Rooms, Tenants & Leases, Financial Ledger & Expenses, Accountant/Management Reports, Audit Logs, and Backup/Restore UI.
