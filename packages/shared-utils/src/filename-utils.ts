const WINDOWS_RESERVED_NAME_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
// eslint-disable-next-line no-control-regex
const CONTROL_AND_FORBIDDEN_RE = /[\u0000-\u001f\u007f<>:"/\\|?*]+/g;
const DISALLOWED_SEGMENT_CHARS_RE = /[^\p{L}\p{N}.-]+/gu;

function trimBoundaryChars(value: string): string {
  return value.replace(/^[.-]+|[.-]+$/g, '');
}

/**
 * Converts a single metadata value (tenant name, building name, room, date)
 * into a clean, Unicode/Ethiopic-safe filename segment without underscores.
 */
export function toFileNameSegment(
  value: string | number | null | undefined,
  maxLength = 36,
): string {
  if (value === null || value === undefined) {
    return '';
  }

  let cleaned = String(value)
    .normalize('NFC')
    .trim()
    .replace(CONTROL_AND_FORBIDDEN_RE, ' ')
    .replace(DISALLOWED_SEGMENT_CHARS_RE, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/-{2,}/g, '-');

  cleaned = trimBoundaryChars(cleaned);
  if (!cleaned) {
    return '';
  }

  if (cleaned.length > maxLength) {
    cleaned = trimBoundaryChars(cleaned.slice(0, maxLength));
  }

  if (!cleaned || WINDOWS_RESERVED_NAME_RE.test(cleaned)) {
    return '';
  }

  return cleaned;
}

/**
 * Joins semantic filename parts with `_`, enforces safe extension and length,
 * and prevents empty or Windows-reserved filenames.
 */
export function buildExportFileName(
  parts: Array<string | number | null | undefined>,
  extension: string,
  options?: {
    fallbackBase?: string;
    maxBaseLength?: number;
  },
): string {
  const normalizedExt = extension.startsWith('.')
    ? extension.toLowerCase()
    : `.${extension.toLowerCase()}`;
  const maxBaseLength = options?.maxBaseLength ?? 140;
  const fallbackBase = toFileNameSegment(options?.fallbackBase ?? 'document', 60) || 'document';

  const segments = parts
    .map((part) => toFileNameSegment(part))
    .filter((segment): segment is string => Boolean(segment));

  let base = segments.length > 0 ? segments.join('_') : fallbackBase;
  if (base.length > maxBaseLength) {
    base = base.slice(0, maxBaseLength).replace(/[-_.]+$/g, '');
  }
  if (!base) {
    base = fallbackBase;
  }
  if (WINDOWS_RESERVED_NAME_RE.test(base)) {
    base = `file_${base}`;
  }

  return `${base}${normalizedExt}`;
}

/**
 * Formats a Date or ISO timestamp as `YYYY-MM-DD_HH-mm-ss` in local wall-clock time.
 */
export function formatLocalDateTimeStamp(input: Date = new Date()): string {
  const year = String(input.getFullYear());
  const month = String(input.getMonth() + 1).padStart(2, '0');
  const day = String(input.getDate()).padStart(2, '0');
  const hours = String(input.getHours()).padStart(2, '0');
  const minutes = String(input.getMinutes()).padStart(2, '0');
  const seconds = String(input.getSeconds()).padStart(2, '0');
  return `${year}-${month}-${day}_${hours}-${minutes}-${seconds}`;
}

/**
 * Sanitizes a user-uploaded filename while preserving Unicode/Ethiopic characters
 * and the original extension.
 */
export function sanitizeUploadedFileName(fileName: string, fallbackBase = 'attachment'): string {
  const trimmed = fileName.trim();
  const baseName = trimmed.split(/[\\/]/).pop()?.trim() || '';
  const match = /^(.*?)(\.[a-zA-Z0-9]{1,12})$/.exec(baseName);
  const rawBase = match ? (match[1] ?? '') : baseName;
  const ext = match ? (match[2] ?? '').toLowerCase() : '';

  let safeBase = (rawBase || '')
    .normalize('NFC')
    .trim()
    .replace(CONTROL_AND_FORBIDDEN_RE, ' ')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');

  if (safeBase.length > 120) {
    safeBase = safeBase.slice(0, 120).replace(/^[.-]+|[.-]+$/g, '');
  }

  if (!safeBase) {
    safeBase = fallbackBase;
  } else if (WINDOWS_RESERVED_NAME_RE.test(safeBase)) {
    safeBase = `file-${safeBase}`;
  }

  return `${safeBase}${ext}`;
}
