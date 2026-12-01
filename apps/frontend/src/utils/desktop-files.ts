import type { PdfTemplatePayload } from '@rent/shared-types';
import { i18n } from '../i18n/index.ts';

type ToastFn = (message: string, severity?: 'success' | 'info' | 'warning' | 'error') => void;

export async function printPdfViaDesktop(
  payload: PdfTemplatePayload,
  showToast: ToastFn,
): Promise<{ filePath: string; sizeBytes: number } | null> {
  if (!window.desktopApi?.exportPdfFromHtml) {
    showToast(i18n.t('health:pdfDesktopRequiredToast'), 'info');
    return null;
  }

  const saved = await window.desktopApi.exportPdfFromHtml({
    html: payload.html,
    fileName: payload.defaultFileName,
    promptSave: true,
  });
  if (!saved) {
    showToast(i18n.t('health:pdfCancelledToast'), 'info');
    return null;
  }
  showToast(i18n.t('health:savedPdfToast', { fileName: payload.defaultFileName }), 'success');
  return saved;
}

export async function openLocalPathViaDesktop(
  targetPath: string,
  showToast: ToastFn,
): Promise<void> {
  if (!window.desktopApi?.openPath) {
    showToast(i18n.t('health:openFilesDesktopRequired'), 'info');
    return;
  }

  try {
    const openError = await window.desktopApi.openPath(targetPath);
    if (openError) {
      showToast(i18n.t('health:unableToOpenFileWithReason', { reason: openError }), 'error');
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : i18n.t('health:unableToOpenFile'), 'error');
  }
}
