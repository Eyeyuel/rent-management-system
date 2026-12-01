import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const KEY_LENGTH_BYTES = 64;
const DUMMY_SALT_HEX = '00112233445566778899aabbccddeeff';
const DUMMY_HASH_HEX = '00'.repeat(KEY_LENGTH_BYTES);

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

/**
 * Burns identical scrypt CPU work when an account does not exist to prevent timing enumeration.
 */
export async function verifyDummyPassword(password: string): Promise<void> {
  await verifyPassword(password, DUMMY_HASH_HEX, DUMMY_SALT_HEX);
}
