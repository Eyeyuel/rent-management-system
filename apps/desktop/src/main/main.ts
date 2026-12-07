import { APP_CONFIG } from '@rent/shared-config';
import { app, type BrowserWindow, dialog, session } from 'electron';
import { BackendManager } from './backend/backend-manager.js';
import { registerIpcHandlers } from './ipc/register-ipc.js';
import { setupSingleInstanceLock } from './lifecycle/single-instance.js';
import { ensureUserDataDirectories } from './lifecycle/user-data.js';
import { createMainWindow } from './windows/main-window.js';

app.setName(APP_CONFIG.name);
const overrideUserDataDir = process.env.RENT_USER_DATA_DIR?.trim();
if (overrideUserDataDir) {
  app.setPath('userData', overrideUserDataDir);
}

let mainWindow: BrowserWindow | null = null;
let backendManager: BackendManager | null = null;
let isQuitting = false;

const hasSingleInstanceLock = setupSingleInstanceLock(app, () => mainWindow);

if (hasSingleInstanceLock) {
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', (event) => {
    if (isQuitting || !backendManager) {
      return;
    }
    event.preventDefault();
    isQuitting = true;
    void backendManager.stop().finally(() => {
      app.quit();
    });
  });

  void app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(false);
    });
    session.defaultSession.setPermissionCheckHandler(() => false);

    const userDataDirs = ensureUserDataDirectories(app.getPath('userData'));
    backendManager = new BackendManager({
      userDataDirs,
      isPackaged: app.isPackaged,
    });

    try {
      await backendManager.start();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`[main] Startup Error: ${message}`);
      await backendManager.stop().catch(() => {});
      if (process.env.CI !== 'true' && process.env.RENT_DISABLE_ERROR_DIALOG !== '1') {
        dialog.showErrorBox(`${APP_CONFIG.name} — Startup Error`, message);
      }
      app.exit(1);
      return;
    }

    registerIpcHandlers({
      backendManager,
      userDataDirs,
      getMainWindow: () => mainWindow,
      isPackaged: app.isPackaged,
    });

    mainWindow = createMainWindow({
      isPackaged: app.isPackaged,
    });

    mainWindow.on('closed', () => {
      mainWindow = null;
    });
  });
}
