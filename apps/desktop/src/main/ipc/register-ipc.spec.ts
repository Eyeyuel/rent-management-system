import path from 'node:path';
import { ensureUserDataDirectories } from '../lifecycle/user-data.js';
import { isAllowedOpenPath, isWithinAllowedDirectories } from './register-ipc.js';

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

  it('allows user-approved save dialog paths while still rejecting unapproved external paths', () => {
    const dirs = ensureUserDataDirectories('/tmp/rent-ipc-test');
    const allowed = [dirs.exports, dirs.documents, dirs.backups];
    const approved = new Set([path.resolve('/home/user/Desktop/statement.pdf')]);

    expect(isAllowedOpenPath('/home/user/Desktop/statement.pdf', allowed, approved)).toBe(true);
    expect(isAllowedOpenPath('/home/user/Desktop/other.pdf', allowed, approved)).toBe(false);
  });
});
