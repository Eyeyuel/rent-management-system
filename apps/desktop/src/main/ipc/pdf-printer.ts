import fs from 'node:fs';
import path from 'node:path';
import type { SavedDesktopBatchResult, SavedDesktopFileResult } from '@rent/shared-types';
import { BrowserWindow, dialog } from 'electron';
import {
  ensureExtension,
  resolveUniqueFilePath,
  sanitizeDesktopFileName,
  sanitizeDesktopFolderName,
} from './export-preferences.js';

export function sanitizePdfFileName(fileName: string): string {
  return sanitizeDesktopFileName(fileName, '.pdf');
}

export async function exportHtmlToPdfFile(options: {
  html: string;
  fileName: string;
  exportsDir: string;
  defaultDir?: string;
  promptSave?: boolean;
  title?: string;
  dedupeWhenAutoSaving?: boolean;
  getMainWindow: () => BrowserWindow | null;
}): Promise<SavedDesktopFileResult | null> {
  const safeName = sanitizePdfFileName(options.fileName);
  const baseDir = options.defaultDir?.trim()
    ? path.resolve(options.defaultDir)
    : options.exportsDir;
  const defaultOutputPath = path.join(baseDir, safeName);

  let targetPath = options.dedupeWhenAutoSaving
    ? resolveUniqueFilePath(baseDir, safeName)
    : defaultOutputPath;

  if (options.promptSave) {
    const win = options.getMainWindow();
    const dialogOptions = {
      title: options.title?.trim() || 'Save PDF Document',
      defaultPath: defaultOutputPath,
      filters: [{ name: 'PDF Documents', extensions: ['pdf'] }],
    };
    const result = win
      ? await dialog.showSaveDialog(win, dialogOptions)
      : await dialog.showSaveDialog(dialogOptions);
    if (result.canceled || !result.filePath) {
      return null;
    }
    targetPath = ensureExtension(result.filePath, '.pdf');
  }

  const pdfWindow = new BrowserWindow({
    show: false,
    width: 1024,
    height: 768,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      javascript: false,
    },
  });

  try {
    await pdfWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(options.html)}`);
    const pdfBuffer = await pdfWindow.webContents.printToPDF({
      printBackground: true,
      pageSize: 'A4',
      preferCSSPageSize: true,
    });

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, pdfBuffer);
    return {
      filePath: targetPath,
      fileName: path.basename(targetPath),
      sizeBytes: pdfBuffer.length,
    };
  } finally {
    if (!pdfWindow.isDestroyed()) {
      pdfWindow.destroy();
    }
  }
}

export async function exportBatchHtmlToPdfFiles(options: {
  items: Array<{ html: string; fileName: string }>;
  exportsDir: string;
  defaultDir?: string;
  batchFolderName?: string;
  promptSave?: boolean;
  title?: string;
  getMainWindow: () => BrowserWindow | null;
}): Promise<SavedDesktopBatchResult | null> {
  if (options.items.length === 0) {
    throw new Error('At least one PDF item is required for batch export');
  }

  const baseDir = options.defaultDir?.trim()
    ? path.resolve(options.defaultDir)
    : options.exportsDir;

  let targetDir: string;
  if (options.promptSave) {
    const win = options.getMainWindow();
    const dialogOptions = {
      title: options.title?.trim() || 'Choose Folder for PDF Exports',
      defaultPath: baseDir,
      properties: ['openDirectory' as const, 'createDirectory' as const],
    };
    const result = win
      ? await dialog.showOpenDialog(win, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions);
    if (result.canceled || !result.filePaths[0]) {
      return null;
    }
    targetDir = path.resolve(result.filePaths[0]);
  } else {
    targetDir = options.batchFolderName?.trim()
      ? path.join(baseDir, sanitizeDesktopFolderName(options.batchFolderName))
      : baseDir;
  }

  fs.mkdirSync(targetDir, { recursive: true });

  const pdfWindow = new BrowserWindow({
    show: false,
    width: 1024,
    height: 768,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      javascript: false,
    },
  });

  const files: SavedDesktopFileResult[] = [];
  let totalSizeBytes = 0;

  try {
    for (const item of options.items) {
      const safeName = sanitizePdfFileName(item.fileName);
      const targetPath = resolveUniqueFilePath(targetDir, safeName);
      await pdfWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(item.html)}`);
      const pdfBuffer = await pdfWindow.webContents.printToPDF({
        printBackground: true,
        pageSize: 'A4',
        preferCSSPageSize: true,
      });

      fs.writeFileSync(targetPath, pdfBuffer);
      totalSizeBytes += pdfBuffer.length;
      files.push({
        filePath: targetPath,
        fileName: path.basename(targetPath),
        sizeBytes: pdfBuffer.length,
      });
    }

    return {
      folderPath: targetDir,
      files,
      totalSizeBytes,
    };
  } finally {
    if (!pdfWindow.isDestroyed()) {
      pdfWindow.destroy();
    }
  }
}
