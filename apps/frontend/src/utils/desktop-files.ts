import type {
  GeneratedDocumentResult,
  PdfTemplatePayload,
  SavedDesktopBatchResult,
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
  fileCount?: number;
  folderPath?: string;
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

function buildFolderSavedToastActions(folderPath: string, showToast: DesktopToastFn) {
  return [
    {
      label: i18n.t('health:openFolder'),
      onClick: () => void openLocalPathViaDesktop(folderPath, showToast),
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
      description: i18n.t('health:savedToFolder', { folder: getParentFolderPath(saved.filePath) }),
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
  showToast(message, 'success', {
    description: i18n.t('health:savedToFolder', {
      folder: getParentFolderPath(fallbackResult.filePath),
    }),
  });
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
    description: i18n.t('health:savedToFolder', { folder: getParentFolderPath(saved.filePath) }),
    actions: buildFileSavedToastActions(saved.filePath, showToast),
  });
  return { ...saved, fileName };
}

function getParentFolderPath(filePath: string): string {
  const lastSep = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
  return lastSep > 0 ? filePath.slice(0, lastSep) : filePath;
}

function buildBatchNotice(
  saved: SavedDesktopBatchResult,
  kind: 'excel' | 'word' | 'pdf',
): ExportedFileNotice {
  const count = saved.files.length;
  const first = saved.files[0];
  const fileName =
    count === 1 && first
      ? first.fileName
      : i18n.t(
          kind === 'pdf'
            ? 'health:batchPdfSummary'
            : kind === 'word'
              ? 'health:batchWordSummary'
              : 'health:batchExcelSummary',
          { count },
        );
  return {
    fileName,
    filePath: first?.filePath ?? saved.folderPath,
    folderPath: saved.folderPath,
    fileCount: count,
    kind,
    sizeBytes: saved.totalSizeBytes,
  };
}

export async function saveBatchExportedDocumentsViaDesktop(
  docs: GeneratedDocumentResult[],
  kind: 'excel' | 'word',
  showToast: DesktopToastFn,
  options?: {
    title?: string;
    batchFolderName?: string;
    successMessage?: string;
  },
): Promise<ExportedFileNotice | null> {
  if (docs.length === 0) {
    return null;
  }

  if (window.desktopApi?.saveBatchExportedFiles) {
    const saved = await window.desktopApi.saveBatchExportedFiles({
      items: docs.map((doc) => ({
        sourcePath: doc.filePath,
        defaultFileName: doc.fileName,
      })),
      kind,
      title:
        options?.title ??
        i18n.t(kind === 'excel' ? 'health:saveBatchExcelTitle' : 'health:saveBatchWordTitle', {
          count: docs.length,
        }),
      batchFolderName: options?.batchFolderName,
    });
    if (!saved) {
      showToast(i18n.t('health:exportCancelledToast'), 'info');
      return null;
    }

    const notice = buildBatchNotice(saved, kind);
    if (saved.files.length === 1 && saved.files[0]) {
      const message =
        options?.successMessage ??
        i18n.t(kind === 'excel' ? 'health:savedExcelToast' : 'health:savedWordToast', {
          fileName: saved.files[0].fileName,
        });
      showToast(message, 'success', {
        description: i18n.t('health:savedToFolder', {
          folder: getParentFolderPath(saved.files[0].filePath),
        }),
        actions: buildFileSavedToastActions(saved.files[0].filePath, showToast),
      });
    } else {
      const message =
        options?.successMessage ??
        i18n.t(kind === 'excel' ? 'health:savedBatchExcelToast' : 'health:savedBatchWordToast', {
          count: saved.files.length,
        });
      showToast(message, 'success', {
        description: i18n.t('health:savedToFolder', { folder: saved.folderPath }),
        actions: buildFolderSavedToastActions(saved.folderPath, showToast),
      });
    }
    return notice;
  }

  const first = docs[0]!;
  const fallbackFolder = getParentFolderPath(first.filePath);
  const totalSizeBytes = docs.reduce((sum, d) => sum + (d.sizeBytes ?? 0), 0);
  const message =
    options?.successMessage ??
    i18n.t(kind === 'excel' ? 'health:savedBatchExcelToast' : 'health:savedBatchWordToast', {
      count: docs.length,
    });
  showToast(message, 'success', {
    description: i18n.t('health:savedToFolder', { folder: fallbackFolder }),
  });
  return {
    fileName:
      docs.length === 1
        ? first.fileName
        : i18n.t(kind === 'word' ? 'health:batchWordSummary' : 'health:batchExcelSummary', {
            count: docs.length,
          }),
    filePath: first.filePath,
    folderPath: fallbackFolder,
    fileCount: docs.length,
    kind,
    sizeBytes: totalSizeBytes,
  };
}

export async function printBatchPdfsViaDesktop(
  items: PdfTemplatePayload[],
  showToast: DesktopToastFn,
  options?: {
    title?: string;
    batchFolderName?: string;
    successMessage?: string;
  },
): Promise<ExportedFileNotice | null> {
  if (items.length === 0) {
    return null;
  }

  if (!window.desktopApi?.exportBatchPdfsFromHtml) {
    if (items.length === 1 && window.desktopApi?.exportPdfFromHtml) {
      const single = await printPdfViaDesktop(items[0]!, showToast);
      return single ? { ...single, kind: 'pdf', fileCount: 1 } : null;
    }
    showToast(i18n.t('health:pdfDesktopRequiredToast'), 'info');
    return null;
  }

  const saved = await window.desktopApi.exportBatchPdfsFromHtml({
    items: items.map((item) => ({
      html: item.html,
      fileName: item.defaultFileName,
    })),
    title: options?.title ?? i18n.t('health:saveBatchPdfTitle', { count: items.length }),
    batchFolderName: options?.batchFolderName,
  });
  if (!saved) {
    showToast(i18n.t('health:pdfCancelledToast'), 'info');
    return null;
  }

  const notice = buildBatchNotice(saved, 'pdf');
  if (saved.files.length === 1 && saved.files[0]) {
    showToast(i18n.t('health:savedPdfToast', { fileName: saved.files[0].fileName }), 'success', {
      description: i18n.t('health:savedToFolder', {
        folder: getParentFolderPath(saved.files[0].filePath),
      }),
      actions: buildFileSavedToastActions(saved.files[0].filePath, showToast),
    });
  } else {
    const message =
      options?.successMessage ?? i18n.t('health:savedBatchPdfToast', { count: saved.files.length });
    showToast(message, 'success', {
      description: i18n.t('health:savedToFolder', { folder: saved.folderPath }),
      actions: buildFolderSavedToastActions(saved.folderPath, showToast),
    });
  }
  return notice;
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
