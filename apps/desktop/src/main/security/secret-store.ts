import fs from 'node:fs';
import path from 'node:path';
import { safeStorage } from 'electron';

export interface EncryptedSecretStore {
  isAvailable(): boolean;
  setSecret(key: string, plaintextValue: string): void;
  getSecret(key: string): string | null;
  deleteSecret(key: string): void;
}

function sanitizeSecretKey(key: string): string {
  const safe = key.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!safe) {
    throw new Error('Secret key must not be empty');
  }
  return safe;
}

/**
 * OS-keychain backed encrypted secret store (`userData/secrets/`) using Electron safeStorage.
 */
export function createEncryptedSecretStore(userDataRoot: string): EncryptedSecretStore {
  const secretsDir = path.join(path.resolve(userDataRoot), 'secrets');

  const resolveSecretPath = (key: string): string =>
    path.join(secretsDir, `${sanitizeSecretKey(key)}.bin`);

  return {
    isAvailable: () => safeStorage.isEncryptionAvailable(),

    setSecret(key: string, plaintextValue: string): void {
      if (!safeStorage.isEncryptionAvailable()) {
        throw new Error('OS credential encryption (safeStorage) is unavailable on this host');
      }
      fs.mkdirSync(secretsDir, { recursive: true, mode: 0o700 });
      const encrypted = safeStorage.encryptString(plaintextValue);
      fs.writeFileSync(resolveSecretPath(key), encrypted, { mode: 0o600 });
    },

    getSecret(key: string): string | null {
      const target = resolveSecretPath(key);
      if (!fs.existsSync(target)) {
        return null;
      }
      if (!safeStorage.isEncryptionAvailable()) {
        throw new Error('OS credential encryption (safeStorage) is unavailable on this host');
      }
      const encrypted = fs.readFileSync(target);
      return safeStorage.decryptString(encrypted);
    },

    deleteSecret(key: string): void {
      const target = resolveSecretPath(key);
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    },
  };
}
