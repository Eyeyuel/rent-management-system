import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { mockPrintToPdf, mockLoadUrl, mockDestroy, mockIsDestroyed, mockShowSaveDialog } =
  vi.hoisted(() => ({
    mockPrintToPdf: vi.fn<() => Promise<Buffer>>(),
    mockLoadUrl: vi.fn<() => Promise<void>>(),
    mockDestroy: vi.fn<() => void>(),
    mockIsDestroyed: vi.fn<() => boolean>(() => false),
    mockShowSaveDialog: vi.fn(),
  }));

vi.mock('electron', () => {
  return {
    BrowserWindow: class MockBrowserWindow {
      webContents = {
        printToPDF: mockPrintToPdf,
      };
      loadURL = mockLoadUrl;
      destroy = mockDestroy;
      isDestroyed = mockIsDestroyed;
    },
    dialog: {
      showSaveDialog: mockShowSaveDialog,
    },
  };
});

import { exportHtmlToPdfFile, sanitizePdfFileName } from './pdf-printer.js';

describe('pdf-printer', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.clearAllMocks();
    for (const dir of tempDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('sanitizes file names and ensures a .pdf extension', () => {
    expect(sanitizePdfFileName('../evil/report 01.pdf')).toBe('report-01.pdf');
    expect(sanitizePdfFileName('monthly-summary')).toBe('monthly-summary.pdf');
    expect(sanitizePdfFileName('   ')).toBe('document.pdf');
    expect(sanitizePdfFileName('Rent-Notice_አበበ-ከበደ_Rm101_2026-12_am.pdf')).toBe(
      'Rent-Notice_አበበ-ከበደ_Rm101_2026-12_am.pdf',
    );
    expect(sanitizePdfFileName('CON.pdf')).toBe('file-CON.pdf');
  });

  it('renders HTML via hidden BrowserWindow printToPDF and writes output to disk', async () => {
    const exportsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-pdf-spec-'));
    tempDirs.push(exportsDir);

    mockLoadUrl.mockResolvedValue(undefined);
    mockPrintToPdf.mockResolvedValue(Buffer.from('%PDF-1.4\n%MockPDF'));

    const result = await exportHtmlToPdfFile({
      html: '<html><body><h1>Test</h1></body></html>',
      fileName: 'test statement',
      exportsDir,
      promptSave: false,
      getMainWindow: () => null,
    });

    expect(result).toEqual({
      filePath: path.join(exportsDir, 'test-statement.pdf'),
      fileName: 'test-statement.pdf',
      sizeBytes: Buffer.from('%PDF-1.4\n%MockPDF').length,
    });
    expect(mockLoadUrl).toHaveBeenCalledTimes(1);
    expect(mockPrintToPdf).toHaveBeenCalledTimes(1);
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    expect(fs.readFileSync(result!.filePath, 'utf8')).toContain('%PDF-1.4');
  });

  it('starts Save As dialog in defaultDir and appends .pdf extension if omitted', async () => {
    const exportsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-pdf-exp-'));
    const docsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-pdf-docs-'));
    tempDirs.push(exportsDir, docsDir);

    mockLoadUrl.mockResolvedValue(undefined);
    mockPrintToPdf.mockResolvedValue(Buffer.from('%PDF-1.4\n%Custom'));
    mockShowSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: path.join(docsDir, 'custom-statement'),
    });

    const result = await exportHtmlToPdfFile({
      html: '<html><body>Custom</body></html>',
      fileName: 'statement.pdf',
      exportsDir,
      defaultDir: docsDir,
      promptSave: true,
      title: 'Save PDF Document',
      getMainWindow: () => null,
    });

    expect(mockShowSaveDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Save PDF Document',
        defaultPath: path.join(docsDir, 'statement.pdf'),
      }),
    );
    expect(result).toEqual({
      filePath: path.join(docsDir, 'custom-statement.pdf'),
      fileName: 'custom-statement.pdf',
      sizeBytes: Buffer.from('%PDF-1.4\n%Custom').length,
    });
    expect(fs.existsSync(path.join(docsDir, 'custom-statement.pdf'))).toBe(true);
  });

  it('returns null without printing when the save dialog is cancelled', async () => {
    const exportsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-pdf-cancel-'));
    tempDirs.push(exportsDir);
    mockShowSaveDialog.mockResolvedValue({ canceled: true, filePath: '' });

    const result = await exportHtmlToPdfFile({
      html: '<html><body>Cancelled</body></html>',
      fileName: 'cancelled.pdf',
      exportsDir,
      promptSave: true,
      getMainWindow: () => null,
    });

    expect(result).toBeNull();
    expect(mockLoadUrl).not.toHaveBeenCalled();
    expect(mockPrintToPdf).not.toHaveBeenCalled();
  });
});
