import {
  buildExportFileName,
  formatLocalDateTimeStamp,
  sanitizeUploadedFileName,
  toFileNameSegment,
} from '@rent/shared-utils';
import { describe, expect, it } from 'vitest';

describe('filename-utils', () => {
  it('builds clean Unicode and Ethiopic export filenames with underscore field separators', () => {
    expect(buildExportFileName(['Rent-Notice', 'አበበ ከበደ', 'Rm101', '2026-12', 'am'], '.pdf')).toBe(
      'Rent-Notice_አበበ-ከበደ_Rm101_2026-12_am.pdf',
    );

    expect(
      buildExportFileName(
        ['Overdue-Notice', 'Abebe / Bikila: *', 'Rm204', '2026-12-07', 'en'],
        '.docx',
      ),
    ).toBe('Overdue-Notice_Abebe-Bikila_Rm204_2026-12-07_en.docx');
  });

  it('guards against Windows reserved device names, path traversal, and empty segments', () => {
    expect(toFileNameSegment('CON')).toBe('');
    expect(toFileNameSegment('nul')).toBe('');
    expect(toFileNameSegment('../evil\\secret')).toBe('evil-secret');
    expect(buildExportFileName(['   ', '---', null], '.pdf')).toBe('document.pdf');
    expect(buildExportFileName(['CON'], '.pdf')).toBe('document.pdf');
    expect(buildExportFileName(['CON'], '.pdf', { fallbackBase: 'CON' })).toBe('document.pdf');
  });

  it('caps excessively long filenames while preserving extension', () => {
    const longTenant = 'VeryLongTenantBusinessNameTradingEnterprisePLCWithExtraWords';
    const result = buildExportFileName(
      ['Rent-Collection', longTenant, longTenant, '2026-12', 'en'],
      '.xlsx',
      {
        maxBaseLength: 60,
      },
    );
    expect(result.endsWith('.xlsx')).toBe(true);
    expect(result.length).toBeLessThanOrEqual(65);
    expect(result).not.toMatch(/[-_.]\.xlsx$/);
  });

  it('sanitizes uploaded filenames while keeping Ethiopic characters and safe extensions', () => {
    expect(sanitizeUploadedFileName('../folder/ብሔራዊ መታወቂያ.pdf')).toBe('ብሔራዊ-መታወቂያ.pdf');
    expect(sanitizeUploadedFileName('CON.pdf')).toBe('file-CON.pdf');
    expect(sanitizeUploadedFileName('   ')).toBe('attachment');
  });

  it('formats local backup timestamps cleanly without colons or milliseconds', () => {
    const stamp = formatLocalDateTimeStamp(new Date(2026, 11, 7, 15, 9, 5));
    expect(stamp).toBe('2026-12-07_15-09-05');
  });
});
