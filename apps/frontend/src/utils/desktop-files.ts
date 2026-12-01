import type { PdfTemplatePayload } from '@rent/shared-types';

type ToastFn = (message: string, severity?: 'success' | 'info' | 'warning' | 'error') => void;

export async function printPdfViaDesktop(
  payload: PdfTemplatePayload,
  showToast: ToastFn,
): Promise<{ filePath: string; sizeBytes: number } | null> {
  if (!window.desktopApi?.exportPdfFromHtml) {
    showToast('PDF printToPDF requires the Electron desktop shell.', 'info');
    return null;
  }

  const saved = await window.desktopApi.exportPdfFromHtml({
    html: payload.html,
    fileName: payload.defaultFileName,
    promptSave: true,
  });
  if (!saved) {
    showToast('PDF export cancelled.', 'info');
    return null;
  }
  showToast(`Saved PDF: ${payload.defaultFileName}`, 'success');
  return saved;
}

export async function openLocalPathViaDesktop(
  targetPath: string,
  showToast: ToastFn,
): Promise<void> {
  if (!window.desktopApi?.openPath) {
    showToast('Opening local files requires the Electron desktop shell.', 'info');
    return;
  }

  try {
    const openError = await window.desktopApi.openPath(targetPath);
    if (openError) {
      showToast(`Unable to open file: ${openError}`, 'error');
    }
  } catch (err) {
    showToast(err instanceof Error ? err.message : 'Unable to open file', 'error');
  }
}
