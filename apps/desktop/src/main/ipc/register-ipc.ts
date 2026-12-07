import fs from 'node:fs';
import path from 'node:path';
import type { UpdateExportPreferencesInput } from '@rent/shared-types';
import { type BrowserWindow, type IpcMainInvokeEvent, dialog, ipcMain, shell } from 'electron';
import type { BackendManager } from '../backend/backend-manager.js';
import type { UserDataDirectories } from '../lifecycle/user-data.js';
import {
  loadExportPreferences,
  rememberLastExportDir,
  rememberLastExportFolder,
  resolveAutoSaveDir,
  resolveSaveDialogDir,
  updateExportPreferences,
} from './export-preferences.js';
import { exportBatchHtmlToPdfFiles, exportHtmlToPdfFile } from './pdf-printer.js';
import { saveBatchStagedExportFiles, saveStagedExportFile } from './save-exported-file.js';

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

function normalizePathForComparison(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

export function isWithinAllowedDirectories(targetPath: string, allowedRoots: string[]): boolean {
  const normalizedTarget = normalizePathForComparison(targetPath);
  return allowedRoots.some((root) => {
    const normalizedRoot = normalizePathForComparison(root);
    const rootPrefix = normalizedRoot.endsWith(path.sep)
      ? normalizedRoot
      : `${normalizedRoot}${path.sep}`;
    return normalizedTarget === normalizedRoot || normalizedTarget.startsWith(rootPrefix);
  });
}

export function isAllowedOpenPath(
  targetPath: string,
  allowedRoots: string[],
  approvedPaths: ReadonlySet<string>,
  approvedDirs: ReadonlySet<string> = new Set(),
): boolean {
  const normalizedTarget = normalizePathForComparison(targetPath);
  for (const approved of approvedPaths) {
    if (normalizePathForComparison(approved) === normalizedTarget) {
      return true;
    }
  }
  return isWithinAllowedDirectories(targetPath, [...allowedRoots, ...approvedDirs]);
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
  const approvedDialogDirs = new Set<string>();

  const initialExportPrefs = loadExportPreferences(userDataDirs.root, userDataDirs.exports);
  if (initialExportPrefs.isCustomDir) {
    approvedDialogDirs.add(path.resolve(initialExportPrefs.defaultExportDir));
  }
  approvedDialogDirs.add(path.resolve(initialExportPrefs.systemDefaultDir));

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
      const resolvedDir = path.resolve(result.filePaths[0]);
      approvedDialogPaths.add(resolvedDir);
      approvedDialogDirs.add(resolvedDir);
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
    if (!isAllowedOpenPath(rawTargetPath, allowedRoots, approvedDialogPaths, approvedDialogDirs)) {
      throw new Error('Path is outside allowed user data directories');
    }
    return shell.openPath(path.resolve(rawTargetPath));
  });

  ipcMain.handle('desktop:show-in-folder', (event, rawTargetPath: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    if (typeof rawTargetPath !== 'string' || !rawTargetPath.trim()) {
      throw new Error('Invalid path');
    }
    if (isBlockedExecutablePath(rawTargetPath)) {
      throw new Error('Revealing executable files is blocked for security');
    }
    const allowedRoots = [userDataDirs.exports, userDataDirs.documents, userDataDirs.backups];
    if (!isAllowedOpenPath(rawTargetPath, allowedRoots, approvedDialogPaths, approvedDialogDirs)) {
      throw new Error('Path is outside allowed user data directories');
    }
    shell.showItemInFolder(path.resolve(rawTargetPath));
  });

  ipcMain.handle('desktop:save-exported-file', async (event, rawOptions: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const options =
      typeof rawOptions === 'object' && rawOptions !== null
        ? (rawOptions as {
            sourcePath?: unknown;
            defaultFileName?: unknown;
            kind?: unknown;
            title?: unknown;
            promptSave?: unknown;
          })
        : {};
    if (typeof options.sourcePath !== 'string' || !options.sourcePath.trim()) {
      throw new Error('Invalid staged export source path');
    }
    if (options.kind !== 'excel' && options.kind !== 'word') {
      throw new Error('Invalid export file kind');
    }
    const defaultFileName =
      typeof options.defaultFileName === 'string' && options.defaultFileName.trim()
        ? options.defaultFileName
        : options.kind === 'excel'
          ? 'report.xlsx'
          : 'document.docx';

    const saved = await saveStagedExportFile({
      sourcePath: options.sourcePath,
      defaultFileName,
      kind: options.kind,
      title: typeof options.title === 'string' ? options.title : undefined,
      promptSave: typeof options.promptSave === 'boolean' ? options.promptSave : undefined,
      userDataRoot: userDataDirs.root,
      exportsDir: userDataDirs.exports,
      getMainWindow,
      isWithinExports: (target) => isWithinAllowedDirectories(target, [userDataDirs.exports]),
      isBlockedExecutable: isBlockedExecutablePath,
    });
    if (saved) {
      approvedDialogPaths.add(path.resolve(saved.filePath));
    }
    return saved;
  });

  ipcMain.handle('desktop:get-export-preferences', (event) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    return loadExportPreferences(userDataDirs.root, userDataDirs.exports);
  });

  ipcMain.handle('desktop:update-export-preferences', (event, rawPatch: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const patchObj =
      typeof rawPatch === 'object' && rawPatch !== null
        ? (rawPatch as Record<string, unknown>)
        : {};
    const patch: UpdateExportPreferencesInput = {};
    if ('defaultExportDir' in patchObj) {
      if (patchObj.defaultExportDir === null || typeof patchObj.defaultExportDir === 'string') {
        patch.defaultExportDir = patchObj.defaultExportDir;
      }
    }
    if (typeof patchObj.askBeforeSaving === 'boolean') {
      patch.askBeforeSaving = patchObj.askBeforeSaving;
    }

    const updated = updateExportPreferences(userDataDirs.root, userDataDirs.exports, patch);
    approvedDialogDirs.add(path.resolve(updated.defaultExportDir));
    return updated;
  });

  ipcMain.handle('desktop:open-export-folder', (event) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const prefs = loadExportPreferences(userDataDirs.root, userDataDirs.exports);
    fs.mkdirSync(prefs.defaultExportDir, { recursive: true });
    approvedDialogDirs.add(path.resolve(prefs.defaultExportDir));
    return shell.openPath(prefs.defaultExportDir);
  });

  ipcMain.handle('desktop:export-pdf-from-html', async (event, rawOptions: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const options =
      typeof rawOptions === 'object' && rawOptions !== null
        ? (rawOptions as {
            html?: unknown;
            fileName?: unknown;
            promptSave?: unknown;
            title?: unknown;
          })
        : {};
    if (typeof options.html !== 'string' || !options.html.trim()) {
      throw new Error('Invalid HTML payload');
    }
    const fileName = typeof options.fileName === 'string' ? options.fileName : 'report.pdf';
    const prefs = loadExportPreferences(userDataDirs.root, userDataDirs.exports);
    const promptSave =
      typeof options.promptSave === 'boolean' ? options.promptSave : prefs.askBeforeSaving;
    const defaultDir = promptSave
      ? resolveSaveDialogDir(userDataDirs.root, userDataDirs.exports)
      : resolveAutoSaveDir(userDataDirs.root, userDataDirs.exports);

    const exported = await exportHtmlToPdfFile({
      html: options.html,
      fileName,
      exportsDir: userDataDirs.exports,
      defaultDir,
      promptSave,
      title: typeof options.title === 'string' ? options.title : undefined,
      dedupeWhenAutoSaving: !promptSave,
      getMainWindow,
    });
    if (exported) {
      rememberLastExportDir(userDataDirs.root, exported.filePath);
      approvedDialogPaths.add(path.resolve(exported.filePath));
    }
    return exported;
  });

  ipcMain.handle('desktop:save-batch-exported-files', async (event, rawOptions: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const options =
      typeof rawOptions === 'object' && rawOptions !== null
        ? (rawOptions as {
            items?: unknown;
            kind?: unknown;
            title?: unknown;
            batchFolderName?: unknown;
            promptSave?: unknown;
          })
        : {};
    if (options.kind !== 'excel' && options.kind !== 'word') {
      throw new Error('Invalid batch export file kind');
    }
    if (!Array.isArray(options.items) || options.items.length === 0 || options.items.length > 100) {
      throw new Error('Batch export requires between 1 and 100 items');
    }

    const fallbackName = options.kind === 'excel' ? 'report.xlsx' : 'document.docx';
    const cleanItems = options.items.map((rawItem) => {
      const item =
        typeof rawItem === 'object' && rawItem !== null
          ? (rawItem as { sourcePath?: unknown; defaultFileName?: unknown })
          : {};
      if (typeof item.sourcePath !== 'string' || !item.sourcePath.trim()) {
        throw new Error('Invalid staged export source path');
      }
      return {
        sourcePath: item.sourcePath,
        defaultFileName:
          typeof item.defaultFileName === 'string' && item.defaultFileName.trim()
            ? item.defaultFileName
            : fallbackName,
      };
    });

    const saved = await saveBatchStagedExportFiles({
      items: cleanItems,
      kind: options.kind,
      title: typeof options.title === 'string' ? options.title : undefined,
      batchFolderName:
        typeof options.batchFolderName === 'string' ? options.batchFolderName : undefined,
      promptSave: typeof options.promptSave === 'boolean' ? options.promptSave : undefined,
      userDataRoot: userDataDirs.root,
      exportsDir: userDataDirs.exports,
      getMainWindow,
      isWithinExports: (target) => isWithinAllowedDirectories(target, [userDataDirs.exports]),
      isBlockedExecutable: isBlockedExecutablePath,
    });
    if (saved) {
      const resolvedFolder = path.resolve(saved.folderPath);
      approvedDialogDirs.add(resolvedFolder);
      approvedDialogPaths.add(resolvedFolder);
      for (const file of saved.files) {
        approvedDialogPaths.add(path.resolve(file.filePath));
      }
    }
    return saved;
  });

  ipcMain.handle('desktop:export-batch-pdfs-from-html', async (event, rawOptions: unknown) => {
    assertTrustedSender(event, isPackaged, devServerUrl);
    const options =
      typeof rawOptions === 'object' && rawOptions !== null
        ? (rawOptions as {
            items?: unknown;
            title?: unknown;
            batchFolderName?: unknown;
            promptSave?: unknown;
          })
        : {};
    if (!Array.isArray(options.items) || options.items.length === 0 || options.items.length > 100) {
      throw new Error('Batch PDF export requires between 1 and 100 items');
    }

    const cleanItems = options.items.map((rawItem, idx) => {
      const item =
        typeof rawItem === 'object' && rawItem !== null
          ? (rawItem as { html?: unknown; fileName?: unknown })
          : {};
      if (typeof item.html !== 'string' || !item.html.trim()) {
        throw new Error('Invalid HTML payload');
      }
      return {
        html: item.html,
        fileName:
          typeof item.fileName === 'string' && item.fileName.trim()
            ? item.fileName
            : `document-${idx + 1}.pdf`,
      };
    });

    const prefs = loadExportPreferences(userDataDirs.root, userDataDirs.exports);
    const promptSave =
      typeof options.promptSave === 'boolean' ? options.promptSave : prefs.askBeforeSaving;
    const defaultDir = promptSave
      ? resolveSaveDialogDir(userDataDirs.root, userDataDirs.exports)
      : resolveAutoSaveDir(userDataDirs.root, userDataDirs.exports);

    const exported = await exportBatchHtmlToPdfFiles({
      items: cleanItems,
      exportsDir: userDataDirs.exports,
      defaultDir,
      batchFolderName:
        typeof options.batchFolderName === 'string' ? options.batchFolderName : undefined,
      promptSave,
      title: typeof options.title === 'string' ? options.title : undefined,
      getMainWindow,
    });
    if (exported) {
      const resolvedFolder = path.resolve(exported.folderPath);
      rememberLastExportFolder(userDataDirs.root, resolvedFolder);
      approvedDialogDirs.add(resolvedFolder);
      approvedDialogPaths.add(resolvedFolder);
      for (const file of exported.files) {
        approvedDialogPaths.add(path.resolve(file.filePath));
      }
    }
    return exported;
  });
}
