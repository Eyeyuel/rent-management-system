# Release, Installation & Manual Upgrade Guide

This document describes how **Rent Management System** is packaged for Windows, how persistent user data is stored safely outside the application install directory, and the step-by-step client upgrade procedure.

---

## 1. Building the Windows Installer (`Setup.exe`)

Installers are built via `electron-builder` using [electron-builder.yml](../apps/desktop/electron-builder.yml) (either on a Windows workstation or automatically via [ci-windows.yml](../.github/workflows/ci-windows.yml) on `windows-latest`):

1. Install and generate dependencies:
   ```bash
   pnpm install --frozen-lockfile
   pnpm prisma:generate
   ```
2. Build all workspaces (`@rent/shared-*`, `@rent/backend`, `@rent/frontend`, `@rent/desktop`):
   ```bash
   pnpm build
   ```
3. Stage self-contained backend + Prisma migrations and build the NSIS installer:
   ```bash
   pnpm --filter @rent/desktop package:win
   ```
4. Output installer:
   `apps/desktop/release/Rent Management System-Setup-<version>.exe`

---

## 2. Where User Data Lives (Survives Upgrades & Uninstalls)

The installed application binaries live in the Windows program directory, while all user data lives separately under Windows `userData`:

```text
%APPDATA%\Rent Management System\
├── database\
│   └── app.db               # Main SQLite database (WAL mode)
├── documents\               # Stored tenant & building documents
├── exports\                 # Generated Excel, Word, and PDF reports
├── backups\                 # Automatic pre-migration & manual DB backups
└── logs\                    # Backend & desktop runtime logs
```

- `deleteAppDataOnUninstall` is set to `false` in `electron-builder.yml`.
- Upgrading to a newer `.exe` or uninstalling the application **never** deletes `%APPDATA%\Rent Management System\`.

---

## 3. Windows SmartScreen Note (Unsigned Installers)

Until an EV or standard Authenticode code-signing certificate is configured in CI:

- Running a downloaded `Rent Management System-Setup-<version>.exe` on Windows may show the **"Windows protected your PC"** Microsoft Defender SmartScreen prompt.
- Click **"More info"** and then **"Run anyway"** to proceed with installation.

_(To enable signed builds later, configure `CSC_LINK` / `CSC_KEY_PASSWORD` secrets in GitHub Actions and set publisher metadata in `electron-builder.yml`.)_

---

## 4. Client Manual Upgrade Procedure

Always follow these steps when updating an existing laptop from an older release (for example `v0.1.0` → `v0.2.0`):

1. **Create a safety backup first:**
   - Copy `%APPDATA%\Rent Management System\database\app.db` (or run a manual backup export) to an external USB drive or backup folder before starting the upgrade.
2. **Close Rent Management System completely:**
   - Close all application windows (`File -> Quit` / Window `X`).
   - Open **Windows Task Manager** (`Ctrl + Shift + Esc`) and confirm neither `RentManagementSystem.exe` nor any orphaned Node/Backend child process is still running.
3. **Run the new installer:**
   - Launch the new `Rent Management System-Setup-<version>.exe` and complete the NSIS wizard (Desktop and Start Menu shortcuts update automatically).
4. **Launch and verify automatic migration:**
   - Start **Rent Management System** after installation finishes.
   - Before running any schema updates via `prisma migrate deploy`, the backend automatically writes a timestamped WAL-safe pre-migration snapshot (`app-pre-migrate-<timestamp>.db` plus `-wal`/`-shm` sidecars) into `%APPDATA%\Rent Management System\backups\`.
   - Sign in with your existing administrator/staff credentials and verify the **System Status** screen reports `API: OK` and `DB: connected`.

---

## 5. Rollback Procedure (If an Upgrade Fails)

1. Close **Rent Management System** completely and confirm no `RentManagementSystem.exe` process remains in Task Manager.
2. Reinstall the previous `Rent Management System-Setup-<old-version>.exe`.
3. In `%APPDATA%\Rent Management System\database\`, replace `app.db` (and delete any stale `app.db-wal` / `app.db-shm` files) with the timestamped `app-pre-migrate-<timestamp>.db` snapshot (plus matching `-wal`/`-shm` if present) from `%APPDATA%\Rent Management System\backups\`.
4. Launch the previous version and confirm login succeeds.
