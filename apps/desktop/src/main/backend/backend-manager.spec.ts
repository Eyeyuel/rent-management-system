import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { API_HEADERS } from '@rent/shared-config';
import { ensureUserDataDirectories } from '../lifecycle/user-data.js';
import { BackendManager } from './backend-manager.js';

const require = createRequire(import.meta.url);
const electronBinary = String(require('electron'));
const testDir = path.dirname(fileURLToPath(import.meta.url));
const backendEntry = path.resolve(testDir, '../../../../backend/dist/main.js');

describe('BackendManager', () => {
  const tempRoots: string[] = [];

  afterEach(() => {
    for (const root of tempRoots.splice(0)) {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('starts NestJS via Electron ELECTRON_RUN_AS_NODE=1, verifies /health, and shuts down cleanly', async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-backend-mgr-'));
    tempRoots.push(tempRoot);
    const userDataDirs = ensureUserDataDirectories(tempRoot);

    const manager = new BackendManager({
      userDataDirs,
      isPackaged: false,
      backendEntryPath: backendEntry,
      execPath: electronBinary,
      startupTimeoutMs: 30_000,
    });

    const config = await manager.start();
    try {
      expect(config.apiBaseUrl).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(config.apiToken.length).toBeGreaterThanOrEqual(32);

      const unauthRes = await fetch(`${config.apiBaseUrl}/health`);
      expect(unauthRes.status).toBe(401);

      const authRes = await fetch(`${config.apiBaseUrl}/health`, {
        headers: { [API_HEADERS.appToken]: config.apiToken },
      });
      expect(authRes.status).toBe(200);
      const body = (await authRes.json()) as { status: string; database?: string };
      expect(body.status).toBe('ok');
      expect(body.database).toBe('connected');
    } finally {
      await manager.stop();
    }

    expect(() => manager.getConfig()).toThrow('Backend is not ready yet');
  }, 35_000);

  it('stops and cleans up the backend child process if startup times out', async () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'rent-backend-timeout-'));
    tempRoots.push(tempRoot);
    const userDataDirs = ensureUserDataDirectories(tempRoot);
    const dummyScript = path.join(tempRoot, 'hang-startup.mjs');
    fs.writeFileSync(dummyScript, 'setInterval(() => {}, 1000);\n');

    const manager = new BackendManager({
      userDataDirs,
      isPackaged: false,
      backendEntryPath: dummyScript,
      execPath: process.execPath,
      startupTimeoutMs: 400,
    });

    await expect(manager.start()).rejects.toThrow(/Backend failed to become ready within 400ms/);
    expect(() => manager.getConfig()).toThrow('Backend is not ready yet');
  }, 15_000);
});
