# Project Architecture & Product Rules

## Single-Admin Operating Model

- This offline-first desktop application runs on a single computer and is managed strictly by a single **`ADMIN`** operator.
- Design and build all new features, UI screens, workflows, settings, notifications, reports, and documentation around the single **`ADMIN`** user.
- Do **not** design or add UI screens, tabs, permission toggles, or user-facing workflows around `ACCOUNTANT` or `STAFF` roles unless explicitly requested in the future (keep the `Users & Roles` management tab hidden).
- Do not break existing backend automated RBAC tests unless explicitly asked to remove legacy roles; focus product development exclusively on the **`ADMIN`** experience.

## Verification, Testing & Linting Policy

### 1. Default to Targeted Checks (Routine Edits)

Do **not** run full-monorepo formatting (`pnpm format`), repo-wide lint, full `pnpm build`, or entire test suites after routine UI, feature, or bug-fix changes. Verify **only** the packages and tests affected by your edit:

- **Format (changed files only):**
  `pnpm exec prettier --write <changed-files>`
- **Frontend (`apps/frontend`):**
  `pnpm --filter @rent/frontend typecheck && pnpm --filter @rent/frontend lint`
  - targeted Vitest: `pnpm --filter @rent/frontend exec vitest run <affected.test.tsx>`
    _(Also run `src/i18n/i18n.test.tsx` whenever files under `apps/frontend/src/i18n/locales/` change.)_
- **Backend (`apps/backend`):**
  `pnpm --filter @rent/backend typecheck && pnpm --filter @rent/backend lint`
  - targeted unit spec (`pnpm --filter @rent/backend exec vitest run <affected.spec.ts>`) or single E2E file (`pnpm --filter @rent/backend exec vitest run --config ./vitest.config.e2e.ts <test/affected.e2e-spec.ts> --hookTimeout=60000`) when API, DB, report, or document-export behavior changes.
- **Shared packages (`packages/shared-*`):**
  Build only the modified package (`pnpm --filter @rent/shared-<name> build`), then typecheck consuming app(s).
- **Prisma (`prisma/schema.prisma`):**
  Run `pnpm prisma:generate`, then targeted backend typecheck and the relevant E2E spec.
- **Desktop (`apps/desktop`):**
  `pnpm --filter @rent/desktop typecheck` + `pnpm --filter @rent/desktop exec vitest run <affected.spec.ts>`

### 2. When to Run Full-Platform Verification

Run full-monorepo verification **only** when:

- The user explicitly asks for full verification/tests/build, **or**
- Preparing a commit, release build, or large cross-cutting milestone (schema + shared packages + backend + frontend).

### 3. Sequential Execution Guard (Full Verification Only)

Never run the full frontend Vitest suite and full backend E2E suite in parallel (CPU contention triggers Prisma/SQLite `beforeAll` hook timeouts). When full verification is required, run in this order:

1. `pnpm format:check && pnpm typecheck && pnpm lint && pnpm --filter @rent/frontend lint && pnpm --filter @rent/backend lint && pnpm build`
2. `pnpm --filter @rent/frontend test`
3. `pnpm --filter @rent/backend test && pnpm --filter @rent/backend exec vitest run --config ./vitest.config.e2e.ts --no-file-parallelism --hookTimeout=60000`

Run Desktop Playwright E2E (`pnpm --filter @rent/desktop test:e2e`) or Electron packaging (`pnpm --filter @rent/desktop package:dir`) **only** when Electron main/preload/IPC or packaging scripts change, or when explicitly requested.

### 4. Reporting Transparency

Always state the exact commands run after your final edit and clearly distinguish **targeted checks** from **full-suite verification**.
