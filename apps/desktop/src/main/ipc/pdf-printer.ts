import fs from 'node:fs';
import path from 'node:path';
import type { SavedDesktopFileResult } from '@rent/shared-types';
import { BrowserWindow, dialog } from 'electron';
import { ensureExtension, resolveUniqueFilePath } from './export-preferences.js';

export function sanitizePdfFileName(fileName: string): string {
  const base = path.basename(fileName.trim() || 'document.pdf');
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, '-');
  return safe.toLowerCase().endsWith('.pdf') ? safe : `${safe}.pdf`;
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
