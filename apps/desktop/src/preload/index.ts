import type { DesktopApi } from '@rent/shared-types';
import { contextBridge, ipcRenderer } from 'electron';

const desktopApi: DesktopApi = {
  getBackendConfig: () => ipcRenderer.invoke('desktop:get-config'),
  selectSavePath: (options) => ipcRenderer.invoke('desktop:select-save-path', options),
  selectOpenPath: (options) => ipcRenderer.invoke('desktop:select-open-path', options),
  selectDirectory: (options) => ipcRenderer.invoke('desktop:select-directory', options),
  openPath: (targetPath) => ipcRenderer.invoke('desktop:open-path', targetPath),
  exportPdfFromHtml: (options) => ipcRenderer.invoke('desktop:export-pdf-from-html', options),
};

contextBridge.exposeInMainWorld('desktopApi', desktopApi);
