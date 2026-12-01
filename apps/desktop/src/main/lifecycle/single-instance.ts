import type { App, BrowserWindow } from 'electron';

export function setupSingleInstanceLock(
  app: App,
  getMainWindow: () => BrowserWindow | null,
): boolean {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    return false;
  }

  app.on('second-instance', () => {
    const win = getMainWindow();
    if (!win) {
      return;
    }
    if (win.isMinimized()) {
      win.restore();
    }
    win.show();
    win.focus();
  });

  return true;
}
