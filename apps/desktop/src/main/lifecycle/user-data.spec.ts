import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { USER_DATA_SUBDIRS } from '@rent/shared-config';
import { ensureUserDataDirectories } from './user-data.js';

describe('ensureUserDataDirectories', () => {
  const createdRoots: string[] = [];

  afterEach(() => {
    for (const root of createdRoots.splice(0)) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('creates all required userData subdirectories and resolves database file path', () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-userdata-'));
    createdRoots.push(tempRoot);

    const dirs = ensureUserDataDirectories(tempRoot);

    for (const subdir of USER_DATA_SUBDIRS) {
      expect(fs.existsSync(path.join(tempRoot, subdir))).toBe(true);
    }
    expect(dirs.databaseFile).toBe(path.join(tempRoot, 'database', 'app.db'));
  });
});
