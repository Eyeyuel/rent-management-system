import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { _electron as electron, expect, test } from '@playwright/test';

const execFileAsync = promisify(execFile);

function resolvePackagedAppPaths(): {
  executablePath: string;
  resourcesPath: string;
} {
  const desktopRoot = path.resolve(__dirname, '..');
  if (process.platform === 'win32') {
    const winDir = path.join(desktopRoot, 'release', 'win-unpacked');
    return {
      executablePath: path.join(winDir, 'RentManagementSystem.exe'),
      resourcesPath: path.join(winDir, 'resources'),
    };
  }

  const linuxDir = path.join(desktopRoot, 'release', 'linux-unpacked');
  return {
    executablePath: path.join(linuxDir, 'RentManagementSystem'),
    resourcesPath: path.join(linuxDir, 'resources'),
  };
}

function getLaunchArgs(): string[] {
  const args: string[] = [];
  if (process.platform === 'linux') {
    args.push('--no-sandbox', '--disable-gpu');
    if (!process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
      args.push('--ozone-platform=headless');
    }
  }
  return args;
}

function buildElectronGuiEnv(userDataDir: string): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'ELECTRON_RUN_AS_NODE') {
      env[key] = value;
    }
  }
  env.RENT_USER_DATA_DIR = userDataDir;
  return env;
}

function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

test.describe.serial('Packaged Electron Desktop Smoke & Upgrade Verification', () => {
  let userDataRoot: string;

  test.beforeAll(() => {
    const { executablePath } = resolvePackagedAppPaths();
    if (!fs.existsSync(executablePath)) {
      throw new Error(
        `Packaged desktop binary not found at ${executablePath}. Run "pnpm --filter @rent/desktop package:dir" (or package:win on Windows) first.`,
      );
    }
    userDataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-packaged-e2e-'));
  });

  test.afterAll(() => {
    if (userDataRoot) {
      fs.rmSync(userDataRoot, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  });

  test('launches packaged app, creates admin + app.db, generates documents, and shuts down cleanly', async () => {
    const { executablePath } = resolvePackagedAppPaths();

    const electronApp = await electron.launch({
      executablePath,
      args: getLaunchArgs(),
      env: buildElectronGuiEnv(userDataRoot),
    });

    let appClosed = false;
    let backendConfig: { apiBaseUrl: string; apiToken: string };
    const electronPid = electronApp.process().pid;

    try {
      expect(electronPid).toBeDefined();

      const window = await electronApp.firstWindow();
      await expect(
        window.getByRole('heading', { level: 1, name: 'Initial Admin Setup' }),
      ).toBeVisible();

      await window.locator('#setup-fullname').fill('Packaged Admin');
      await window.locator('#setup-username').fill('admin');
      await window.locator('#setup-password').fill('StrongPassword123');
      await window.getByRole('button', { name: /Create Admin Account/i }).click();

      await expect(
        window.getByRole('heading', { level: 1, name: /Add Your First Building/i }),
      ).toBeVisible();
      await window.getByLabel(/Building Name/i).fill('Smoke Tower');
      await window.getByLabel(/Building Code/i).fill('SMK-1');
      await window.getByLabel(/Address/i).fill('Bole, Addis Ababa');
      await window.getByRole('button', { name: /Save & Continue/i }).click();

      const settingsNav = window.getByRole('link', { name: /Backups & Settings/i });
      await expect(settingsNav).toBeVisible();
      await settingsNav.click();
      await expect(window.getByText('Export & Download Location')).toBeVisible();
      await window.getByRole('tab', { name: /System Status/i }).click();

      await expect(window.getByRole('heading', { level: 1, name: 'System Status' })).toBeVisible();
      await expect(window.getByText('API: OK')).toBeVisible();
      await expect(window.getByText('DB: connected')).toBeVisible();

      backendConfig = await window.evaluate(() => {
        const w = globalThis as unknown as {
          desktopApi?: {
            getBackendConfig: () => Promise<{ apiBaseUrl: string; apiToken: string }>;
          };
        };
        return w.desktopApi!.getBackendConfig();
      });

      const dbFile = path.join(userDataRoot, 'database', 'app.db');
      expect(fs.existsSync(dbFile)).toBe(true);

      const savedExportsDir = path.join(userDataRoot, 'saved-exports');

      await electronApp.evaluate(({ dialog }, destDir) => {
        const g = globalThis as unknown as { __saveDialogDefaultPaths?: string[] };
        g.__saveDialogDefaultPaths = [];
        const sep = process.platform === 'win32' ? '\\' : '/';
        (
          dialog as unknown as {
            showSaveDialog: (
              winOrOpts: { defaultPath?: string },
              maybeOpts?: { defaultPath?: string },
            ) => Promise<{ canceled: boolean; filePath: string }>;
          }
        ).showSaveDialog = async (winOrOpts, maybeOpts) => {
          const opts = maybeOpts ?? winOrOpts ?? {};
          const defaultPath = typeof opts.defaultPath === 'string' ? opts.defaultPath : '';
          if (defaultPath) {
            g.__saveDialogDefaultPaths?.push(defaultPath);
          }
          const fileName = defaultPath.split(/[\\/]/).pop() || 'export.bin';
          return {
            canceled: false,
            filePath: `${destDir}${sep}${fileName}`,
          };
        };
      }, savedExportsDir);

      await window.getByRole('button', { name: /Export Sample Excel/i }).click();
      await expect(window.getByText(/Saved: Sample-Report_.*\.xlsx/i)).toBeVisible();
      await expect(
        window.getByText(/Excel Inspection: sheets \[System Summary\], rows: 5/i),
      ).toBeVisible();

      await window.getByRole('button', { name: /Export Sample Word/i }).click();
      await expect(window.getByText(/Saved: Sample-Notice_.*\.docx/i)).toBeVisible();

      const saveDialogPaths = await electronApp.evaluate(() => {
        const g = globalThis as unknown as { __saveDialogDefaultPaths?: string[] };
        return g.__saveDialogDefaultPaths ?? [];
      });
      expect(saveDialogPaths.some((p) => p.endsWith('.xlsx'))).toBe(true);
      expect(saveDialogPaths.some((p) => p.endsWith('.docx'))).toBe(true);

      const savedFiles = fs.readdirSync(savedExportsDir);
      expect(savedFiles.some((name) => name.endsWith('.xlsx'))).toBe(true);
      expect(savedFiles.some((name) => name.endsWith('.docx'))).toBe(true);

      const stagedFiles = fs.readdirSync(path.join(userDataRoot, 'exports'));
      expect(stagedFiles.some((name) => name.endsWith('.xlsx'))).toBe(false);
      expect(stagedFiles.some((name) => name.endsWith('.docx'))).toBe(false);

      await electronApp.close();
      appClosed = true;
    } finally {
      if (!appClosed) {
        await electronApp.close().catch(() => {});
      }
    }

    if (electronPid !== undefined) {
      await expect.poll(() => isProcessAlive(electronPid), { timeout: 10_000 }).toBe(false);
    }

    await expect
      .poll(
        async () => {
          try {
            await fetch(`${backendConfig.apiBaseUrl}/health`, {
              headers: { 'x-app-token': backendConfig.apiToken },
            });
            return true;
          } catch {
            return false;
          }
        },
        { timeout: 10_000 },
      )
      .toBe(false);
  });

  test('runs pre-migration backup on v1->v2 schema upgrade and preserves existing admin & login', async () => {
    const { executablePath, resourcesPath } = resolvePackagedAppPaths();
    const backupsDir = path.join(userDataRoot, 'backups');
    const dbFile = path.join(userDataRoot, 'database', 'app.db');
    const v2PrismaDir = path.join(userDataRoot, 'v2-prisma');

    fs.cpSync(path.join(resourcesPath, 'prisma'), v2PrismaDir, { recursive: true });
    const v2MigrationDir = path.join(v2PrismaDir, 'migrations', '20270101000000_v2_upgrade_test');
    fs.mkdirSync(v2MigrationDir, { recursive: true });
    fs.writeFileSync(
      path.join(v2MigrationDir, 'migration.sql'),
      'ALTER TABLE "SystemSetting" ADD COLUMN "notes" TEXT;\n',
    );

    const migrationRunnerUrl = pathToFileURL(
      path.join(resourcesPath, 'backend', 'dist', 'database', 'prisma', 'migration-runner.js'),
    ).href;
    const normalizedDb = dbFile.replace(/\\/g, '/');
    const dbUrl = `file:${normalizedDb}?connection_limit=1`;
    const schemaPath = path.join(v2PrismaDir, 'schema.prisma');

    const migrateScript = `
      import { runPrismaMigrateDeploy } from ${JSON.stringify(migrationRunnerUrl)};
      const result = await runPrismaMigrateDeploy({
        databaseUrl: ${JSON.stringify(dbUrl)},
        backupsDir: ${JSON.stringify(backupsDir)},
        prismaSchemaPath: ${JSON.stringify(schemaPath)},
      });
      console.log(JSON.stringify(result));
    `;

    const { stdout } = await execFileAsync(
      executablePath,
      ['--input-type=module', '-e', migrateScript],
      {
        env: {
          ...process.env,
          ELECTRON_RUN_AS_NODE: '1',
        },
      },
    );

    const migrationResult = JSON.parse(stdout.trim().split('\n').at(-1) ?? '{}') as {
      backupPath?: string | null;
    };
    expect(migrationResult.backupPath).toBeTruthy();
    expect(fs.existsSync(migrationResult.backupPath!)).toBe(true);

    const electronApp = await electron.launch({
      executablePath,
      args: getLaunchArgs(),
      env: buildElectronGuiEnv(userDataRoot),
    });

    try {
      const window = await electronApp.firstWindow();
      await expect(window.getByRole('heading', { level: 1, name: 'Sign In' })).toBeVisible();

      await window.locator('#login-username').fill('admin');
      await window.locator('#login-password').fill('StrongPassword123');
      await window.getByRole('button', { name: /Sign In/i }).click();

      const settingsNavAfterLogin = window.getByRole('link', { name: /Backups & Settings/i });
      await expect(settingsNavAfterLogin).toBeVisible();
      await settingsNavAfterLogin.click();
      await window.getByRole('tab', { name: /System Status/i }).click();

      await expect(window.getByRole('heading', { level: 1, name: 'System Status' })).toBeVisible();
      await expect(window.getByText('API: OK')).toBeVisible();
      await expect(window.getByText('DB: connected')).toBeVisible();
    } finally {
      await electronApp.close().catch(() => {});
    }
  });
});
