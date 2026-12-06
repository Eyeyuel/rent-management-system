import path from 'node:path';
import { ensureUserDataDirectories } from '../lifecycle/user-data.js';
import {
  isAllowedOpenPath,
  isBlockedExecutablePath,
  isTrustedIpcUrl,
  isWithinAllowedDirectories,
} from './register-ipc.js';

describe('isWithinAllowedDirectories & isAllowedOpenPath', () => {
  it('allows paths inside exports/documents/backups and blocks traversal outside', () => {
    const dirs = ensureUserDataDirectories('/tmp/rent-ipc-test');
    const allowed = [dirs.exports, dirs.documents, dirs.backups];

    expect(isWithinAllowedDirectories(path.join(dirs.exports, 'report.xlsx'), allowed)).toBe(true);
    expect(isWithinAllowedDirectories(path.join(dirs.documents, 'lease.docx'), allowed)).toBe(true);
    expect(
      isWithinAllowedDirectories(path.join(dirs.exports, '..', 'database', 'app.db'), allowed),
    ).toBe(false);
    expect(isWithinAllowedDirectories('/etc/passwd', allowed)).toBe(false);
  });

  it('allows user-approved save dialog paths and approved directories while rejecting external paths', () => {
    const dirs = ensureUserDataDirectories('/tmp/rent-ipc-test');
    const allowed = [dirs.exports, dirs.documents, dirs.backups];
    const approved = new Set([path.resolve('/home/user/Desktop/statement.pdf')]);
    const approvedDirs = new Set([path.resolve('/media/usb-backups')]);

    expect(isAllowedOpenPath('/home/user/Desktop/statement.pdf', allowed, approved)).toBe(true);
    expect(
      isAllowedOpenPath('/media/usb-backups/rent-backup.db', allowed, approved, approvedDirs),
    ).toBe(true);
    expect(isAllowedOpenPath('/home/user/Desktop/other.pdf', allowed, approved, approvedDirs)).toBe(
      false,
    );
  });

  it('validates trusted IPC origins and blocks dangerous executable extensions', () => {
    expect(isTrustedIpcUrl('file:///app/index.html', true)).toBe(true);
    expect(
      isTrustedIpcUrl('http://127.0.0.1:5173/#/buildings', false, 'http://127.0.0.1:5173'),
    ).toBe(true);
    expect(isTrustedIpcUrl('https://evil.example/payload', false, 'http://127.0.0.1:5173')).toBe(
      false,
    );
    expect(isTrustedIpcUrl('http://127.0.0.1:5173', true, 'http://127.0.0.1:5173')).toBe(false);
    expect(isTrustedIpcUrl(undefined, true)).toBe(false);

    expect(isBlockedExecutablePath('/tmp/exports/installer.exe')).toBe(true);
    expect(isBlockedExecutablePath('/tmp/exports/script.ps1')).toBe(true);
    expect(isBlockedExecutablePath('/tmp/exports/statement.pdf')).toBe(false);
    expect(isBlockedExecutablePath('/tmp/exports/report.xlsx')).toBe(false);
  });
});
