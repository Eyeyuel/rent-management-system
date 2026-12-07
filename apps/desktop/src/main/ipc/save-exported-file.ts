import fs from 'node:fs';
import path from 'node:path';
import type { SavedDesktopBatchResult, SavedDesktopFileResult } from '@rent/shared-types';
import { type BrowserWindow, dialog } from 'electron';
import {
  ensureExtension,
  loadExportPreferences,
  rememberLastExportDir,
  rememberLastExportFolder,
  resolveAutoSaveDir,
  resolveSaveDialogDir,
  resolveUniqueFilePath,
  sanitizeDesktopFileName,
  sanitizeDesktopFolderName,
} from './export-preferences.js';

export function sanitizeExportFileName(fileName: string, expectedExt: '.xlsx' | '.docx'): string {
  return sanitizeDesktopFileName(fileName, expectedExt);
}

function removeFileQuietly(targetPath: string, exportsDir: string): void {
  try {
    fs.rmSync(targetPath, { force: true });
    const stagingRoot = path.resolve(exportsDir, '.staging');
    const parentDir = path.dirname(path.resolve(targetPath));
    if (path.dirname(parentDir) === stagingRoot) {
      fs.rmdirSync(parentDir);
    }
  } catch {
    // Best-effort cleanup of staged file and temp directory
  }
}

export async function saveStagedExportFile(options: {
  sourcePath: string;
  defaultFileName: string;
  kind: 'excel' | 'word';
  title?: string;
  promptSave?: boolean;
  userDataRoot: string;
  exportsDir: string;
  getMainWindow: () => BrowserWindow | null;
  isWithinExports: (targetPath: string) => boolean;
  isBlockedExecutable: (targetPath: string) => boolean;
}): Promise<SavedDesktopFileResult | null> {
  const resolvedSource = path.resolve(options.sourcePath);
  if (!options.isWithinExports(resolvedSource) || options.isBlockedExecutable(resolvedSource)) {
    throw new Error('Staged export source path is outside allowed exports directory');
  }
  if (!fs.existsSync(resolvedSource) || !fs.statSync(resolvedSource).isFile()) {
    throw new Error('Generated export file no longer exists');
  }

  const expectedExt: '.xlsx' | '.docx' = options.kind === 'excel' ? '.xlsx' : '.docx';
  const safeName = sanitizeExportFileName(options.defaultFileName, expectedExt);
  const prefs = loadExportPreferences(options.userDataRoot, options.exportsDir);
  const shouldPrompt =
    typeof options.promptSave === 'boolean' ? options.promptSave : prefs.askBeforeSaving;

  let targetPath: string;
  if (shouldPrompt) {
    const startDir = resolveSaveDialogDir(options.userDataRoot, options.exportsDir);
    const defaultOutputPath = path.join(startDir, safeName);
    const win = options.getMainWindow();
    const dialogOptions = {
      title:
        options.title?.trim() ||
        (options.kind === 'excel' ? 'Save Excel Workbook' : 'Save Word Document'),
      defaultPath: defaultOutputPath,
      filters:
        options.kind === 'excel'
          ? [{ name: 'Excel Workbooks', extensions: ['xlsx'] }]
          : [{ name: 'Word Documents', extensions: ['docx'] }],
    };

    const result = win
      ? await dialog.showSaveDialog(win, dialogOptions)
      : await dialog.showSaveDialog(dialogOptions);

    if (result.canceled || !result.filePath) {
      removeFileQuietly(resolvedSource, options.exportsDir);
      return null;
    }

    targetPath = ensureExtension(result.filePath, expectedExt);
  } else {
    const autoDir = resolveAutoSaveDir(options.userDataRoot, options.exportsDir);
    targetPath = resolveUniqueFilePath(autoDir, safeName);
  }

  const resolvedTarget = path.resolve(targetPath);
  if (options.isBlockedExecutable(resolvedTarget)) {
    throw new Error('Saving to executable file extensions is blocked for security');
  }

  fs.mkdirSync(path.dirname(resolvedTarget), { recursive: true });
  try {
    const isSamePath =
      process.platform === 'win32'
        ? resolvedTarget.toLowerCase() === resolvedSource.toLowerCase()
        : resolvedTarget === resolvedSource;
    if (!isSamePath) {
      fs.copyFileSync(resolvedSource, resolvedTarget);
      removeFileQuietly(resolvedSource, options.exportsDir);
    }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    if (code === 'EBUSY' || code === 'EACCES' || code === 'EPERM') {
      throw new Error(
        'Cannot overwrite the selected file because it is open in another program or read-only. Close it or choose a different file name.',
        { cause: err },
      );
    }
    throw err;
  }

  rememberLastExportDir(options.userDataRoot, resolvedTarget);
  const stat = fs.statSync(resolvedTarget);
  return {
    filePath: resolvedTarget,
    fileName: path.basename(resolvedTarget),
    sizeBytes: stat.size,
  };
}

export async function saveBatchStagedExportFiles(options: {
  items: Array<{ sourcePath: string; defaultFileName: string }>;
  kind: 'excel' | 'word';
  title?: string;
  batchFolderName?: string;
  promptSave?: boolean;
  userDataRoot: string;
  exportsDir: string;
  getMainWindow: () => BrowserWindow | null;
  isWithinExports: (targetPath: string) => boolean;
  isBlockedExecutable: (targetPath: string) => boolean;
}): Promise<SavedDesktopBatchResult | null> {
  if (options.items.length === 0) {
    throw new Error('At least one staged export item is required');
  }

  const expectedExt: '.xlsx' | '.docx' = options.kind === 'excel' ? '.xlsx' : '.docx';
  const validated = options.items.map((item) => {
    const resolvedSource = path.resolve(item.sourcePath);
    if (!options.isWithinExports(resolvedSource) || options.isBlockedExecutable(resolvedSource)) {
      throw new Error('Staged export source path is outside allowed exports directory');
    }
    if (!fs.existsSync(resolvedSource) || !fs.statSync(resolvedSource).isFile()) {
      throw new Error('Generated export file no longer exists');
    }
    return {
      resolvedSource,
      safeName: sanitizeExportFileName(item.defaultFileName, expectedExt),
    };
  });

  const prefs = loadExportPreferences(options.userDataRoot, options.exportsDir);
  const shouldPrompt =
    typeof options.promptSave === 'boolean' ? options.promptSave : prefs.askBeforeSaving;

  let targetDir: string;
  if (shouldPrompt) {
    const startDir = resolveSaveDialogDir(options.userDataRoot, options.exportsDir);
    const win = options.getMainWindow();
    const dialogOptions = {
      title:
        options.title?.trim() ||
        (options.kind === 'excel'
          ? 'Choose Folder for Excel Workbooks'
          : 'Choose Folder for Word Documents'),
      defaultPath: startDir,
      properties: ['openDirectory' as const, 'createDirectory' as const],
    };

    const result = win
      ? await dialog.showOpenDialog(win, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);

    if (result.canceled || !result.filePaths[0]) {
      for (const entry of validated) {
        removeFileQuietly(entry.resolvedSource, options.exportsDir);
      }
      return null;
    }

    targetDir = path.resolve(result.filePaths[0]);
  } else {
    const autoDir = resolveAutoSaveDir(options.userDataRoot, options.exportsDir);
    targetDir = options.batchFolderName?.trim()
      ? path.join(autoDir, sanitizeDesktopFolderName(options.batchFolderName))
      : autoDir;
  }

  fs.mkdirSync(targetDir, { recursive: true });

  const files: SavedDesktopFileResult[] = [];
  let totalSizeBytes = 0;

  for (const entry of validated) {
    const resolvedTarget = path.resolve(resolveUniqueFilePath(targetDir, entry.safeName));
    if (options.isBlockedExecutable(resolvedTarget)) {
      throw new Error('Saving to executable file extensions is blocked for security');
    }

    const isSamePath =
      process.platform === 'win32'
        ? resolvedTarget.toLowerCase() === entry.resolvedSource.toLowerCase()
        : resolvedTarget === entry.resolvedSource;
    if (!isSamePath) {
      fs.copyFileSync(entry.resolvedSource, resolvedTarget);
      removeFileQuietly(entry.resolvedSource, options.exportsDir);
    }

    const stat = fs.statSync(resolvedTarget);
    totalSizeBytes += stat.size;
    files.push({
      filePath: resolvedTarget,
      fileName: path.basename(resolvedTarget),
      sizeBytes: stat.size,
    });
  }

  rememberLastExportFolder(options.userDataRoot, targetDir);
  return {
    folderPath: targetDir,
    files,
    totalSizeBytes,
  };
}
