import type { DesktopApi } from '@rent/shared-types';
import { contextBridge, ipcRenderer } from 'electron';

const desktopApi: DesktopApi = {
  getBackendConfig: () => ipcRenderer.invoke('desktop:get-config'),
  selectSavePath: (options) => ipcRenderer.invoke('desktop:select-save-path', options),
  selectOpenPath: (options) => ipcRenderer.invoke('desktop:select-open-path', options),
  selectDirectory: (options) => ipcRenderer.invoke('desktop:select-directory', options),
  openPath: (targetPath) => ipcRenderer.invoke('desktop:open-path', targetPath),
  showItemInFolder: (targetPath) => ipcRenderer.invoke('desktop:show-in-folder', targetPath),
  saveExportedFile: (options) => ipcRenderer.invoke('desktop:save-exported-file', options),
  saveBatchExportedFiles: (options) =>
    ipcRenderer.invoke('desktop:save-batch-exported-files', options),
  getExportPreferences: () => ipcRenderer.invoke('desktop:get-export-preferences'),
  updateExportPreferences: (patch) =>
    ipcRenderer.invoke('desktop:update-export-preferences', patch),
  openExportFolder: () => ipcRenderer.invoke('desktop:open-export-folder'),
  exportPdfFromHtml: (options) => ipcRenderer.invoke('desktop:export-pdf-from-html', options),
  exportBatchPdfsFromHtml: (options) =>
    ipcRenderer.invoke('desktop:export-batch-pdfs-from-html', options),
};

contextBridge.exposeInMainWorld('desktopApi', desktopApi);
