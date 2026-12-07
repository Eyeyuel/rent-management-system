import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const {
  mockPrintToPdf,
  mockLoadUrl,
  mockDestroy,
  mockIsDestroyed,
  mockShowSaveDialog,
  mockShowOpenDialog,
  mockWindowConstructions,
} = vi.hoisted(() => ({
  mockPrintToPdf: vi.fn<() => Promise<Buffer>>(),
  mockLoadUrl: vi.fn<() => Promise<void>>(),
  mockDestroy: vi.fn<() => void>(),
  mockIsDestroyed: vi.fn<() => boolean>(() => false),
  mockShowSaveDialog: vi.fn(),
  mockShowOpenDialog: vi.fn(),
  mockWindowConstructions: vi.fn<() => void>(),
}));

vi.mock('electron', () => {
  return {
    BrowserWindow: class MockBrowserWindow {
      constructor() {
        mockWindowConstructions();
      }
      webContents = {
        printToPDF: mockPrintToPdf,
      };
      loadURL = mockLoadUrl;
      destroy = mockDestroy;
      isDestroyed = mockIsDestroyed;
    },
    dialog: {
      showSaveDialog: mockShowSaveDialog,
      showOpenDialog: mockShowOpenDialog,
    },
  };
});

import {
  exportBatchHtmlToPdfFiles,
  exportHtmlToPdfFile,
  sanitizePdfFileName,
} from './pdf-printer.js';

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

  it('prompts once for a folder and reuses one hidden BrowserWindow for batch PDF exports', async () => {
    const exportsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-pdf-batch-'));
    const chosenDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-pdf-batch-out-'));
    tempDirs.push(exportsDir, chosenDir);

    mockLoadUrl.mockResolvedValue(undefined);
    mockPrintToPdf.mockResolvedValue(Buffer.from('%PDF-1.4\n%Batch'));
    mockShowOpenDialog.mockResolvedValue({ canceled: false, filePaths: [chosenDir] });

    const result = await exportBatchHtmlToPdfFiles({
      items: [
        { html: '<html><body>A</body></html>', fileName: 'Rent-Notice_Abebe_Rm101_2026-12_en.pdf' },
        {
          html: '<html><body>B</body></html>',
          fileName: 'Rent-Notice_አበበ-ከበደ_Rm102_2026-12_am.pdf',
        },
      ],
      exportsDir,
      promptSave: true,
      title: 'Choose Export Folder',
      getMainWindow: () => null,
    });

    expect(mockShowOpenDialog).toHaveBeenCalledTimes(1);
    expect(mockWindowConstructions).toHaveBeenCalledTimes(1);
    expect(mockDestroy).toHaveBeenCalledTimes(1);
    expect(mockPrintToPdf).toHaveBeenCalledTimes(2);
    expect(result?.folderPath).toBe(chosenDir);
    expect(result?.files.map((f) => f.fileName)).toEqual([
      'Rent-Notice_Abebe_Rm101_2026-12_en.pdf',
      'Rent-Notice_አበበ-ከበደ_Rm102_2026-12_am.pdf',
    ]);
    expect(fs.existsSync(path.join(chosenDir, 'Rent-Notice_Abebe_Rm101_2026-12_en.pdf'))).toBe(
      true,
    );
    expect(fs.existsSync(path.join(chosenDir, 'Rent-Notice_አበበ-ከበደ_Rm102_2026-12_am.pdf'))).toBe(
      true,
    );
  });

  it('auto-saves batch PDFs into a named subfolder with collision-safe suffixes', async () => {
    const exportsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-pdf-auto-batch-'));
    tempDirs.push(exportsDir);
    const batchDir = path.join(exportsDir, 'Rent-Notices_Due-Soon');
    fs.mkdirSync(batchDir, { recursive: true });
    fs.writeFileSync(path.join(batchDir, 'notice-1.pdf'), 'OLD', 'utf8');

    mockLoadUrl.mockResolvedValue(undefined);
    mockPrintToPdf.mockResolvedValue(Buffer.from('%PDF-1.4\n%Auto'));

    const result = await exportBatchHtmlToPdfFiles({
      items: [{ html: '<html><body>C</body></html>', fileName: 'notice-1.pdf' }],
      exportsDir,
      batchFolderName: 'Rent-Notices_Due-Soon',
      promptSave: false,
      getMainWindow: () => null,
    });

    expect(mockShowOpenDialog).not.toHaveBeenCalled();
    expect(result?.folderPath).toBe(batchDir);
    expect(result?.files[0]?.fileName).toBe('notice-1 (1).pdf');
    expect(fs.existsSync(path.join(batchDir, 'notice-1 (1).pdf'))).toBe(true);
  });
});
