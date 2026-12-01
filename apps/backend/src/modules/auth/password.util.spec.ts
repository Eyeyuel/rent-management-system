import { hashPassword, verifyPassword } from './password.util.js';

describe('password.util', () => {
  it('hashes with unique random salts and verifies correctly', async () => {
    const first = await hashPassword('StrongPass123!');
    const second = await hashPassword('StrongPass123!');

    expect(first.passwordSalt).not.toBe(second.passwordSalt);
    expect(first.passwordHash).not.toBe(second.passwordHash);

    expect(await verifyPassword('StrongPass123!', first.passwordHash, first.passwordSalt)).toBe(
      true,
    );
    expect(await verifyPassword('WrongPass!', first.passwordHash, first.passwordSalt)).toBe(false);
  });
});
