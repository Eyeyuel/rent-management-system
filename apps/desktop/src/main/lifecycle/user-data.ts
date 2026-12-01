import fs from 'node:fs';
import path from 'node:path';
import { DATABASE_FILENAME, USER_DATA_SUBDIRS } from '@rent/shared-config';

export interface UserDataDirectories {
  root: string;
  database: string;
  databaseFile: string;
  documents: string;
  exports: string;
  backups: string;
  logs: string;
}

export function ensureUserDataDirectories(userDataRoot: string): UserDataDirectories {
  fs.mkdirSync(userDataRoot, { recursive: true });

  for (const subdir of USER_DATA_SUBDIRS) {
    fs.mkdirSync(path.join(userDataRoot, subdir), { recursive: true });
  }

  const database = path.join(userDataRoot, 'database');
  return {
    root: userDataRoot,
    database,
    databaseFile: path.join(database, DATABASE_FILENAME),
    documents: path.join(userDataRoot, 'documents'),
    exports: path.join(userDataRoot, 'exports'),
    backups: path.join(userDataRoot, 'backups'),
    logs: path.join(userDataRoot, 'logs'),
  };
}
