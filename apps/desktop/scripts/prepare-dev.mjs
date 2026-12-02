import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '../../..');

// Clear stale watch outputs so wait-on waits for fresh watch builds rather than pre-existing dist files.
for (const relativeDir of ['apps/backend/dist', 'apps/desktop/dist']) {
  fs.rmSync(path.join(repoRoot, relativeDir), { recursive: true, force: true });
}
