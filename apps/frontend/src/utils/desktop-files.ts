import type {
  GeneratedDocumentResult,
  PdfTemplatePayload,
  SavedDesktopFileResult,
} from '@rent/shared-types';
import type { AlertColor } from '@mui/material';
import type { ToastOptions } from '../components/toast-context.ts';
import { i18n } from '../i18n/index.ts';

export type DesktopToastFn = (
  message: string,
  severity?: AlertColor,
  options?: ToastOptions,
) => void;

export interface ExportedFileNotice {
  fileName: string;
  filePath: string;
  kind: 'excel' | 'word' | 'pdf';
  sizeBytes?: number;
}

function buildFileSavedToastActions(targetPath: string, showToast: DesktopToastFn) {
  return [
    {
      label: i18n.t('health:openFile'),
      onClick: () => void openLocalPathViaDesktop(targetPath, showToast),
    },
    {
      label: i18n.t('health:showInFolder'),
      onClick: () => void showInFolderViaDesktop(targetPath, showToast),
    },
  ];
}

export async function saveExportedDocumentViaDesktop(
  doc: GeneratedDocumentResult,
  kind: 'excel' | 'word',
  showToast: DesktopToastFn,
  options?: {
    successMessage?: string;
  },
): Promise<SavedDesktopFileResult | null> {
  if (window.desktopApi?.saveExportedFile) {
    const saved = await window.desktopApi.saveExportedFile({
      sourcePath: doc.filePath,
      defaultFileName: doc.fileName,
      kind,
      title: kind === 'excel' ? i18n.t('health:saveExcelTitle') : i18n.t('health:saveWordTitle'),
    });
    if (!saved) {
      showToast(i18n.t('health:exportCancelledToast'), 'info');
      return null;
    }

    const message =
      options?.successMessage ??
      i18n.t(kind === 'excel' ? 'health:savedExcelToast' : 'health:savedWordToast', {
        fileName: saved.fileName,
      });
    showToast(message, 'success', {
      actions: buildFileSavedToastActions(saved.filePath, showToast),
    });
    return saved;
  }

  const fallbackResult: SavedDesktopFileResult = {
    filePath: doc.filePath,
    fileName: doc.fileName,
    sizeBytes: doc.sizeBytes,
  };
  const message =
    options?.successMessage ??
    i18n.t(kind === 'excel' ? 'health:savedExcelToast' : 'health:savedWordToast', {
      fileName: fallbackResult.fileName,
    });
  showToast(message, 'success');
  return fallbackResult;
}

export async function printPdfViaDesktop(
  payload: PdfTemplatePayload,
  showToast: DesktopToastFn,
): Promise<SavedDesktopFileResult | null> {
  if (!window.desktopApi?.exportPdfFromHtml) {
    showToast(i18n.t('health:pdfDesktopRequiredToast'), 'info');
    return null;
  }

  const saved = await window.desktopApi.exportPdfFromHtml({
    html: payload.html,
    fileName: payload.defaultFileName,
    title: i18n.t('health:savePdfTitle'),
  });
  if (!saved) {
    showToast(i18n.t('health:pdfCancelledToast'), 'info');
    return null;
  }
  const fileName = saved.fileName || payload.defaultFileName;
  showToast(i18n.t('health:savedPdfToast', { fileName }), 'success', {
    actions: buildFileSavedToastActions(saved.filePath, showToast),
  });
  return { ...saved, fileName };
}

export async function openLocalPathViaDesktop(
  targetPath: string,
  showToast: DesktopToastFn,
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

export async function showInFolderViaDesktop(
  targetPath: string,
  showToast: DesktopToastFn,
): Promise<void> {
  if (!window.desktopApi?.showItemInFolder) {
    showToast(i18n.t('health:openFilesDesktopRequired'), 'info');
    return;
  }

  try {
    await window.desktopApi.showItemInFolder(targetPath);
  } catch (err) {
    showToast(err instanceof Error ? err.message : i18n.t('health:unableToShowInFolder'), 'error');
  }
}
