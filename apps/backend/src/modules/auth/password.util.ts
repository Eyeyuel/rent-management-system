import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const KEY_LENGTH_BYTES = 64;

export interface PasswordHashResult {
  passwordHash: string;
  passwordSalt: string;
}

export async function hashPassword(password: string): Promise<PasswordHashResult> {
  const passwordSalt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, passwordSalt, KEY_LENGTH_BYTES)) as Buffer;
  return {
    passwordHash: derived.toString('hex'),
    passwordSalt,
  };
}

export async function verifyPassword(
  password: string,
  storedHashHex: string,
  storedSaltHex: string,
): Promise<boolean> {
  const expectedBuf = Buffer.from(storedHashHex, 'hex');
  const actualBuf = (await scryptAsync(password, storedSaltHex, expectedBuf.length)) as Buffer;
  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}
