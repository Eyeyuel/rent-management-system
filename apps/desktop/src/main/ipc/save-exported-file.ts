import fs from 'node:fs';
import path from 'node:path';
import type { SavedDesktopFileResult } from '@rent/shared-types';
import { type BrowserWindow, dialog } from 'electron';
import {
  ensureExtension,
  loadExportPreferences,
  rememberLastExportDir,
  resolveAutoSaveDir,
  resolveSaveDialogDir,
  resolveUniqueFilePath,
} from './export-preferences.js';

export function sanitizeExportFileName(fileName: string, expectedExt: '.xlsx' | '.docx'): string {
  const fallback = expectedExt === '.xlsx' ? 'report.xlsx' : 'document.docx';
  const base = path.basename(fileName.trim() || fallback);
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, '-');
  return safe.toLowerCase().endsWith(expectedExt) ? safe : `${safe}${expectedExt}`;
}

function removeFileQuietly(targetPath: string): void {
  try {
    fs.rmSync(targetPath, { force: true });
  } catch {
    // Best-effort cleanup of staged file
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
      removeFileQuietly(resolvedSource);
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
      removeFileQuietly(resolvedSource);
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
