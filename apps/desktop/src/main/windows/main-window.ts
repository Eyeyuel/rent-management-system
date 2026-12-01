import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { APP_CONFIG } from '@rent/shared-config';
import { BrowserWindow } from 'electron';

export interface MainWindowOptions {
  isPackaged: boolean;
  resourcesPath?: string;
}

function resolveFrontendTarget(options: MainWindowOptions): {
  kind: 'url' | 'file';
  target: string;
  allowedOrigin: string;
} {
  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (!options.isPackaged && devUrl) {
    const parsed = new URL(devUrl);
    return {
      kind: 'url',
      target: devUrl,
      allowedOrigin: parsed.origin,
    };
  }

  const indexPath = options.isPackaged
    ? path.join(options.resourcesPath ?? process.resourcesPath, 'frontend', 'index.html')
    : path.resolve(__dirname, '../../../frontend/dist/index.html');

  return {
    kind: 'file',
    target: indexPath,
    allowedOrigin: pathToFileURL(indexPath).href,
  };
}

export const PACKAGED_CONTENT_SECURITY_POLICY =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data:; connect-src http://127.0.0.1:*; object-src 'none'; base-uri 'none'; frame-ancestors 'none';";

export function createMainWindow(options: MainWindowOptions): BrowserWindow {
  const preloadPath = path.join(__dirname, '../preload/index.cjs');
  const { kind, target, allowedOrigin } = resolveFrontendTarget(options);

  const win = new BrowserWindow({
    title: APP_CONFIG.name,
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: preloadPath,
    },
  });

  if (options.isPackaged) {
    win.webContents.session.webRequest.onHeadersReceived((details, callback) => {
      if (details.url.startsWith('file://')) {
        callback({
          responseHeaders: {
            ...details.responseHeaders,
            'Content-Security-Policy': [PACKAGED_CONTENT_SECURITY_POLICY],
          },
        });
        return;
      }
      callback({ responseHeaders: details.responseHeaders });
    });
  }

  win.once('ready-to-show', () => {
    win.show();
  });

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  win.webContents.on('will-navigate', (event, navigationUrl) => {
    if (kind === 'url') {
      try {
        const parsed = new URL(navigationUrl);
        if (parsed.origin === allowedOrigin) {
          return;
        }
      } catch {
        // Block invalid URLs
      }
      event.preventDefault();
      return;
    }

    const baseFileUrl = allowedOrigin.split('#')[0] ?? '';
    const isAllowedFileNav =
      navigationUrl === baseFileUrl ||
      navigationUrl.startsWith(`${baseFileUrl}#`) ||
      navigationUrl.startsWith(`${baseFileUrl}?`);
    if (!isAllowedFileNav) {
      event.preventDefault();
    }
  });

  if (kind === 'url') {
    void win.loadURL(target);
  } else {
    void win.loadFile(target);
  }

  return win;
}
