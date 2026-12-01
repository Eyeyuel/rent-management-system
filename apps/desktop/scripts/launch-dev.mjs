import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const electronBinary = require('electron');
const desktopRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const child = spawn(String(electronBinary), ['.'], {
  cwd: desktopRoot,
  stdio: 'inherit',
  env: {
    ...process.env,
    VITE_DEV_SERVER_URL: process.env.VITE_DEV_SERVER_URL ?? 'http://127.0.0.1:5173',
  },
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});
