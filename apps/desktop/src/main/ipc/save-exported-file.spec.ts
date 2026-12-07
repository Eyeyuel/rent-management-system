import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { mockShowSaveDialog, mockGetPath } = vi.hoisted(() => ({
  mockShowSaveDialog: vi.fn(),
  mockGetPath: vi.fn<(name: string) => string>(),
}));

vi.mock('electron', () => ({
  app: {
    getPath: mockGetPath,
  },
  dialog: {
    showSaveDialog: mockShowSaveDialog,
  },
}));

import {
  loadExportPreferences,
  resolveSaveDialogDir,
  updateExportPreferences,
} from './export-preferences.js';
import { isBlockedExecutablePath, isWithinAllowedDirectories } from './register-ipc.js';
import { saveStagedExportFile } from './save-exported-file.js';

describe('export-preferences & saveStagedExportFile', () => {
  let tempRoot: string;
  let userDataDir: string;
  let exportsDir: string;
  let docsDir: string;
  let customDir: string;

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-export-save-'));
    userDataDir = path.join(tempRoot, 'userData');
    exportsDir = path.join(userDataDir, 'exports');
    docsDir = path.join(tempRoot, 'Documents');
    customDir = path.join(tempRoot, 'CustomExports');
    fs.mkdirSync(exportsDir, { recursive: true });
    fs.mkdirSync(docsDir, { recursive: true });
    fs.mkdirSync(customDir, { recursive: true });
    mockGetPath.mockReturnValue(docsDir);
  });

  afterEach(() => {
    vi.clearAllMocks();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('defaults to OS Documents with askBeforeSaving=true and persists custom folder & reset', () => {
    const initial = loadExportPreferences(userDataDir, exportsDir);
    expect(initial).toEqual({
      defaultExportDir: docsDir,
      systemDefaultDir: docsDir,
      isCustomDir: false,
      askBeforeSaving: true,
    });

    const updated = updateExportPreferences(userDataDir, exportsDir, {
      defaultExportDir: customDir,
      askBeforeSaving: false,
    });
    expect(updated).toEqual({
      defaultExportDir: customDir,
      systemDefaultDir: docsDir,
      isCustomDir: true,
      askBeforeSaving: false,
    });

    const reset = updateExportPreferences(userDataDir, exportsDir, { defaultExportDir: null });
    expect(reset.isCustomDir).toBe(false);
    expect(reset.defaultExportDir).toBe(docsDir);
    expect(reset.askBeforeSaving).toBe(false);
  });

  it('prompts Save As in Documents/last-used folder, appends extension, moves staged file, and remembers folder', async () => {
    const stagedFile = path.join(exportsDir, 'accrual-report.xlsx');
    fs.writeFileSync(stagedFile, 'MOCK_XLSX_BYTES', 'utf8');

    const chosenDir = path.join(tempRoot, 'Picked');
    fs.mkdirSync(chosenDir, { recursive: true });
    mockShowSaveDialog.mockResolvedValue({
      canceled: false,
      filePath: path.join(chosenDir, 'My Accrual Export'),
    });

    const saved = await saveStagedExportFile({
      sourcePath: stagedFile,
      defaultFileName: 'accrual-report.xlsx',
      kind: 'excel',
      userDataRoot: userDataDir,
      exportsDir,
      getMainWindow: () => null,
      isWithinExports: (target) => isWithinAllowedDirectories(target, [exportsDir]),
      isBlockedExecutable: isBlockedExecutablePath,
    });

    expect(mockShowSaveDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultPath: path.join(docsDir, 'accrual-report.xlsx'),
      }),
    );
    expect(saved).toEqual({
      filePath: path.join(chosenDir, 'My Accrual Export.xlsx'),
      fileName: 'My Accrual Export.xlsx',
      sizeBytes: Buffer.from('MOCK_XLSX_BYTES').length,
    });
    expect(fs.existsSync(saved!.filePath)).toBe(true);
    expect(fs.existsSync(stagedFile)).toBe(false);
    expect(resolveSaveDialogDir(userDataDir, exportsDir)).toBe(chosenDir);
  });

  it('deletes staged temp file and returns null when Save As is cancelled', async () => {
    const stagedFile = path.join(exportsDir, 'lease-agreement.docx');
    fs.writeFileSync(stagedFile, 'MOCK_DOCX_BYTES', 'utf8');
    mockShowSaveDialog.mockResolvedValue({ canceled: true, filePath: '' });

    const saved = await saveStagedExportFile({
      sourcePath: stagedFile,
      defaultFileName: 'lease-agreement.docx',
      kind: 'word',
      userDataRoot: userDataDir,
      exportsDir,
      getMainWindow: () => null,
      isWithinExports: (target) => isWithinAllowedDirectories(target, [exportsDir]),
      isBlockedExecutable: isBlockedExecutablePath,
    });

    expect(saved).toBeNull();
    expect(fs.existsSync(stagedFile)).toBe(false);
  });

  it('auto-saves directly with unique filenames when askBeforeSaving is false', async () => {
    updateExportPreferences(userDataDir, exportsDir, {
      defaultExportDir: customDir,
      askBeforeSaving: false,
    });
    fs.writeFileSync(path.join(customDir, 'summary.xlsx'), 'FIRST', 'utf8');

    const stagedFile = path.join(exportsDir, 'summary.xlsx');
    fs.writeFileSync(stagedFile, 'SECOND', 'utf8');

    const saved = await saveStagedExportFile({
      sourcePath: stagedFile,
      defaultFileName: 'summary.xlsx',
      kind: 'excel',
      userDataRoot: userDataDir,
      exportsDir,
      getMainWindow: () => null,
      isWithinExports: (target) => isWithinAllowedDirectories(target, [exportsDir]),
      isBlockedExecutable: isBlockedExecutablePath,
    });

    expect(mockShowSaveDialog).not.toHaveBeenCalled();
    expect(saved?.filePath).toBe(path.join(customDir, 'summary (1).xlsx'));
    expect(fs.readFileSync(saved!.filePath, 'utf8')).toBe('SECOND');
  });

  it('auto-saves from .staging into exportsDir without spurious (1), preserves Ethiopic names, and cleans temp dir', async () => {
    updateExportPreferences(userDataDir, exportsDir, {
      defaultExportDir: exportsDir,
      askBeforeSaving: false,
    });

    const stageSubDir = path.join(exportsDir, '.staging', 'stage-123');
    fs.mkdirSync(stageSubDir, { recursive: true });
    const fileName = 'Overdue-Notice_አበበ-ከበደ_Rm101_2026-12-07_am.docx';
    const stagedFile = path.join(stageSubDir, fileName);
    fs.writeFileSync(stagedFile, 'ETHIOPIC_DOCX', 'utf8');

    const saved = await saveStagedExportFile({
      sourcePath: stagedFile,
      defaultFileName: fileName,
      kind: 'word',
      userDataRoot: userDataDir,
      exportsDir,
      getMainWindow: () => null,
      isWithinExports: (target) => isWithinAllowedDirectories(target, [exportsDir]),
      isBlockedExecutable: isBlockedExecutablePath,
    });

    expect(saved?.filePath).toBe(path.join(exportsDir, fileName));
    expect(saved?.fileName).toBe(fileName);
    expect(fs.readFileSync(saved!.filePath, 'utf8')).toBe('ETHIOPIC_DOCX');
    expect(fs.existsSync(stageSubDir)).toBe(false);
  });

  it('rejects staged paths outside exports directory', async () => {
    const outsideFile = path.join(tempRoot, 'secret.txt');
    fs.writeFileSync(outsideFile, 'secret', 'utf8');

    await expect(
      saveStagedExportFile({
        sourcePath: outsideFile,
        defaultFileName: 'secret.xlsx',
        kind: 'excel',
        userDataRoot: userDataDir,
        exportsDir,
        getMainWindow: () => null,
        isWithinExports: (target) => isWithinAllowedDirectories(target, [exportsDir]),
        isBlockedExecutable: isBlockedExecutablePath,
      }),
    ).rejects.toThrow('outside allowed exports directory');
  });
});
