import path from 'node:path';
import { type BrowserWindow, type IpcMainInvokeEvent, dialog, ipcMain, shell } from 'electron';
import type { BackendManager } from '../backend/backend-manager.js';
import type { UserDataDirectories } from '../lifecycle/user-data.js';
import { exportHtmlToPdfFile } from './pdf-printer.js';

interface SaveDialogInput {
  title?: string;
  defaultPath?: string;
  filters?: Array<{ name: string; extensions: string[] }>;
}

interface OpenDialogInput {
  title?: string;
  filters?: Array<{ name: string; extensions: string[] }>;
}

const BLOCKED_EXECUTABLE_EXTENSION_RE =
  /\.(exe|dll|bat|cmd|ps1|sh|msi|vbs|vbe|js|jse|wsf|wsh|scr|com|appimage|hta)$/i;

export function isBlockedExecutablePath(targetPath: string): boolean {
  return BLOCKED_EXECUTABLE_EXTENSION_RE.test(targetPath.trim());
}

export function isTrustedIpcUrl(
  senderUrl: string | undefined,
  isPackaged: boolean,
  devServerUrl = process.env.VITE_DEV_SERVER_URL,
): boolean {
  if (!senderUrl) {
    return false;
  }
  if (senderUrl.startsWith('file://')) {
    return true;
  }
  if (!isPackaged && devServerUrl) {
    try {
      return new URL(senderUrl).origin === new URL(devServerUrl).origin;
    } catch {
      return false;
    }
  }
  return false;
}

function assertTrustedSender(
  event: IpcMainInvokeEvent,
  isPackaged: boolean,
  devServerUrl?: string,
): void {
  const senderUrl = event.senderFrame?.url ?? event.sender?.getURL();
  if (!isTrustedIpcUrl(senderUrl, isPackaged, devServerUrl)) {
    throw new Error('Untrusted IPC sender origin');
  }
}

export function isWithinAllowedDirectories(targetPath: string, allowedRoots: string[]): boolean {
  const resolvedTarget = path.resolve(targetPath);
  return allowedRoots.some((root) => {
    const resolvedRoot = path.resolve(root);
    return (
      resolvedTarget === resolvedRoot || resolvedTarget.startsWith(`${resolvedRoot}${path.sep}`)
    );
  });
}

export function isAllowedOpenPath(
  targetPath: string,
  allowedRoots: string[],
  approvedPaths: ReadonlySet<string>,
): boolean {
  const resolvedTarget = path.resolve(targetPath);
  return (
    isWithinAllowedDirectories(resolvedTarget, allowedRoots) || approvedPaths.has(resolvedTarget)
  );
}

function sanitizeFilters(
  filters: unknown,
): Array<{ name: string; extensions: string[] }> | undefined {
  if (!Array.isArray(filters)) {
    return undefined;
  }
  const clean = filters.filter(
    (entry): entry is { name: string; extensions: string[] } =>
      typeof entry === 'object' &&
      entry !== null &&
      typeof (entry as { name: unknown }).name === 'string' &&
      Array.isArray((entry as { extensions: unknown }).extensions) &&
      (entry as { extensions: unknown[] }).extensions.every((ext) => typeof ext === 'string'),
  );
  return clean.length > 0 ? clean : undefined;
}

export function registerIpcHandlers(deps: {
  backendManager: BackendManager;
  userDataDirs: UserDataDirectories;
  getMainWindow: () => BrowserWindow | null;
  isPackaged?: boolean;
  devServerUrl?: string;
}): void {
  const {
    backendManager,
    userDataDirs,
    getMainWindow,
    isPackaged = false,
    devServerUrl = process.env.VITE_DEV_SERVER_URL,
  } = deps;
  const approvedDialogPaths = new Set<string>();

  ipcMain.handle('desktop:get-config', (event) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    return backendManager.getConfig();
  });

  ipcMain.handle('desktop:select-save-path', async (event, rawOptions: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const options =
      typeof rawOptions === 'object' && rawOptions !== null ? (rawOptions as SaveDialogInput) : {};
    const win = getMainWindow();
    const dialogOptions = {
      title: typeof options.title === 'string' ? options.title : 'Save File',
      defaultPath: typeof options.defaultPath === 'string' ? options.defaultPath : undefined,
      filters: sanitizeFilters(options.filters),
    };
    const result = win
      ? await dialog.showSaveDialog(win, dialogOptions)
      : await dialog.showSaveDialog(dialogOptions);
    if (!result.canceled && result.filePath) {
      approvedDialogPaths.add(path.resolve(result.filePath));
      return result.filePath;
    }
    return null;
  });

  ipcMain.handle('desktop:select-open-path', async (event, rawOptions: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const options =
      typeof rawOptions === 'object' && rawOptions !== null ? (rawOptions as OpenDialogInput) : {};
    const win = getMainWindow();
    const dialogOptions = {
      title: typeof options.title === 'string' ? options.title : 'Select File',
      properties: ['openFile' as const],
      filters: sanitizeFilters(options.filters),
    };
    const result = win
      ? await dialog.showOpenDialog(win, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    if (!result.canceled && result.filePaths[0]) {
      approvedDialogPaths.add(path.resolve(result.filePaths[0]));
      return result.filePaths[0];
    }
    return null;
  });

  ipcMain.handle('desktop:select-directory', async (event, rawOptions: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const options =
      typeof rawOptions === 'object' && rawOptions !== null
        ? (rawOptions as { title?: unknown })
        : {};
    const win = getMainWindow();
    const dialogOptions = {
      title: typeof options.title === 'string' ? options.title : 'Select Folder',
      properties: ['openDirectory' as const, 'createDirectory' as const],
    };
    const result = win
      ? await dialog.showOpenDialog(win, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    if (!result.canceled && result.filePaths[0]) {
      approvedDialogPaths.add(path.resolve(result.filePaths[0]));
      return result.filePaths[0];
    }
    return null;
  });

  ipcMain.handle('desktop:open-path', async (event, rawTargetPath: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    if (typeof rawTargetPath !== 'string' || !rawTargetPath.trim()) {
      throw new Error('Invalid path');
    }
    if (isBlockedExecutablePath(rawTargetPath)) {
      throw new Error('Opening executable files is blocked for security');
    }
    const allowedRoots = [userDataDirs.exports, userDataDirs.documents, userDataDirs.backups];
    if (!isAllowedOpenPath(rawTargetPath, allowedRoots, approvedDialogPaths)) {
      throw new Error('Path is outside allowed user data directories');
    }
    return shell.openPath(path.resolve(rawTargetPath));
  });

  ipcMain.handle('desktop:export-pdf-from-html', async (event, rawOptions: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const options =
      typeof rawOptions === 'object' && rawOptions !== null
        ? (rawOptions as { html?: unknown; fileName?: unknown; promptSave?: unknown })
        : {};
    if (typeof options.html !== 'string' || !options.html.trim()) {
      throw new Error('Invalid HTML payload');
    }
    const fileName = typeof options.fileName === 'string' ? options.fileName : 'report.pdf';
    const promptSave = Boolean(options.promptSave);

    const exported = await exportHtmlToPdfFile({
      html: options.html,
      fileName,
      exportsDir: userDataDirs.exports,
      promptSave,
      getMainWindow,
    });
    if (exported) {
      approvedDialogPaths.add(path.resolve(exported.filePath));
    }
    return exported;
  });
}
