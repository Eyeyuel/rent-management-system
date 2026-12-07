import fs from 'node:fs';
import path from 'node:path';
import type { DesktopExportPreferences, UpdateExportPreferencesInput } from '@rent/shared-types';
import { app } from 'electron';

const PREFS_FILENAME = 'export-preferences.json';

interface StoredExportPreferences {
  defaultExportDir?: string | null;
  lastExportDir?: string | null;
  askBeforeSaving?: boolean;
}

function isExistingDirectory(dirPath: string | null | undefined): dirPath is string {
  if (!dirPath || !dirPath.trim()) {
    return false;
  }
  try {
    return fs.existsSync(dirPath) && fs.statSync(dirPath).isDirectory();
  } catch {
    return false;
  }
}

export function resolveSystemDocumentsDir(fallbackDir: string): string {
  try {
    if (typeof app?.getPath === 'function') {
      const docs = app.getPath('documents');
      if (docs && docs.trim()) {
        return path.resolve(docs);
      }
    }
  } catch {
    // Fallback when running in unit tests or headless environments without Documents path
  }
  return path.resolve(fallbackDir);
}

function readStoredPreferences(userDataRoot: string): StoredExportPreferences {
  const prefsPath = path.join(userDataRoot, PREFS_FILENAME);
  try {
    if (!fs.existsSync(prefsPath)) {
      return {};
    }
    const raw = JSON.parse(fs.readFileSync(prefsPath, 'utf8')) as unknown;
    if (typeof raw !== 'object' || raw === null) {
      return {};
    }
    const obj = raw as Record<string, unknown>;
    return {
      defaultExportDir: typeof obj.defaultExportDir === 'string' ? obj.defaultExportDir : null,
      lastExportDir: typeof obj.lastExportDir === 'string' ? obj.lastExportDir : null,
      askBeforeSaving: typeof obj.askBeforeSaving === 'boolean' ? obj.askBeforeSaving : undefined,
    };
  } catch {
    return {};
  }
}

function writeStoredPreferences(userDataRoot: string, next: StoredExportPreferences): void {
  const prefsPath = path.join(userDataRoot, PREFS_FILENAME);
  fs.mkdirSync(userDataRoot, { recursive: true });
  fs.writeFileSync(prefsPath, JSON.stringify(next, null, 2), 'utf8');
}

export function loadExportPreferences(
  userDataRoot: string,
  fallbackExportsDir: string,
): DesktopExportPreferences {
  const stored = readStoredPreferences(userDataRoot);
  const systemDefaultDir = resolveSystemDocumentsDir(fallbackExportsDir);
  const hasCustom = isExistingDirectory(stored.defaultExportDir);
  const defaultExportDir = hasCustom ? path.resolve(stored.defaultExportDir!) : systemDefaultDir;

  return {
    defaultExportDir,
    systemDefaultDir,
    isCustomDir: hasCustom,
    askBeforeSaving: stored.askBeforeSaving ?? true,
  };
}

export function resolveSaveDialogDir(userDataRoot: string, fallbackExportsDir: string): string {
  const stored = readStoredPreferences(userDataRoot);
  if (isExistingDirectory(stored.defaultExportDir)) {
    return path.resolve(stored.defaultExportDir);
  }
  if (isExistingDirectory(stored.lastExportDir)) {
    return path.resolve(stored.lastExportDir);
  }
  const systemDefaultDir = resolveSystemDocumentsDir(fallbackExportsDir);
  return isExistingDirectory(systemDefaultDir)
    ? systemDefaultDir
    : path.resolve(fallbackExportsDir);
}

export function resolveAutoSaveDir(userDataRoot: string, fallbackExportsDir: string): string {
  const prefs = loadExportPreferences(userDataRoot, fallbackExportsDir);
  fs.mkdirSync(prefs.defaultExportDir, { recursive: true });
  return prefs.defaultExportDir;
}

export function rememberLastExportFolder(userDataRoot: string, folderPath: string): void {
  try {
    const stored = readStoredPreferences(userDataRoot);
    writeStoredPreferences(userDataRoot, {
      ...stored,
      lastExportDir: path.resolve(folderPath),
    });
  } catch {
    // Non-fatal preference persistence
  }
}

export function rememberLastExportDir(userDataRoot: string, savedFilePath: string): void {
  rememberLastExportFolder(userDataRoot, path.dirname(path.resolve(savedFilePath)));
}

export function updateExportPreferences(
  userDataRoot: string,
  fallbackExportsDir: string,
  patch: UpdateExportPreferencesInput,
): DesktopExportPreferences {
  const stored = readStoredPreferences(userDataRoot);
  const next: StoredExportPreferences = { ...stored };

  if ('defaultExportDir' in patch) {
    if (patch.defaultExportDir === null || patch.defaultExportDir === '') {
      next.defaultExportDir = null;
    } else if (typeof patch.defaultExportDir === 'string') {
      const resolved = path.resolve(patch.defaultExportDir.trim());
      if (!isExistingDirectory(resolved)) {
        throw new Error(`Selected export folder does not exist: ${resolved}`);
      }
      next.defaultExportDir = resolved;
    }
  }

  if (typeof patch.askBeforeSaving === 'boolean') {
    next.askBeforeSaving = patch.askBeforeSaving;
  }

  writeStoredPreferences(userDataRoot, next);
  return loadExportPreferences(userDataRoot, fallbackExportsDir);
}

const WINDOWS_RESERVED_NAME_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
// eslint-disable-next-line no-control-regex
const CONTROL_AND_FORBIDDEN_RE = /[\u0000-\u001f\u007f<>:"/\\|?*]+/g;

function sanitizeDesktopBaseSegment(rawValue: string, fallback: string, maxLength: number): string {
  let safeBase = rawValue
    .normalize('NFC')
    .trim()
    .replace(CONTROL_AND_FORBIDDEN_RE, ' ')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');

  if (safeBase.length > maxLength) {
    safeBase = safeBase.slice(0, maxLength).replace(/^[.-]+|[.-]+$/g, '');
  }

  if (!safeBase) {
    return fallback;
  }
  return WINDOWS_RESERVED_NAME_RE.test(safeBase) ? `file-${safeBase}` : safeBase;
}

export function sanitizeDesktopFolderName(folderName: string, fallback = 'Batch-Export'): string {
  const baseName = path.basename(folderName.trim() || '');
  return sanitizeDesktopBaseSegment(baseName, fallback, 80);
}

export function sanitizeDesktopFileName(
  fileName: string,
  expectedExt: '.xlsx' | '.docx' | '.pdf',
): string {
  const fallbackBase = expectedExt === '.xlsx' ? 'report' : 'document';
  const rawBaseName = path.basename(fileName.trim() || '');
  const withoutExt = rawBaseName.toLowerCase().endsWith(expectedExt)
    ? rawBaseName.slice(0, -expectedExt.length)
    : rawBaseName;

  const safeBase = sanitizeDesktopBaseSegment(withoutExt, fallbackBase, 140);
  return `${safeBase}${expectedExt}`;
}

export function ensureExtension(filePath: string, expectedExt: '.xlsx' | '.docx' | '.pdf'): string {
  return filePath.toLowerCase().endsWith(expectedExt) ? filePath : `${filePath}${expectedExt}`;
}

export function resolveUniqueFilePath(dir: string, fileName: string): string {
  const parsed = path.parse(fileName);
  let candidate = path.join(dir, fileName);
  let counter = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${parsed.name} (${counter})${parsed.ext}`);
    counter += 1;
  }
  return candidate;
}
