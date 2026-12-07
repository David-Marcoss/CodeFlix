import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { PasswordHasher } from '../../application/password-hasher';

const N = 131072;
const r = 8;
const p = 1;
const derive = (password: string, salt: string) =>
  new Promise<Buffer>((resolve, reject) => {
    scrypt(
      password,
      salt,
      64,
      { N, r, p, maxmem: 256 * 1024 * 1024 },
      (error, key) => {
        if (error) reject(error);
        else resolve(key);
      },
    );
  });

export class ScryptPasswordHasher extends PasswordHasher {
  async hash(password: string) {
    const salt = randomBytes(16).toString('hex');
    const key = await derive(password, salt);
    return `scrypt$${N}$${r}$${p}$${salt}$${key.toString('hex')}`;
  }

  async verify(password: string, hash: string) {
    const [algorithm, cost, blockSize, parallelism, salt, encoded, extra] =
      hash.split('$');
    if (
      algorithm !== 'scrypt' ||
      +cost !== N ||
      +blockSize !== r ||
      +parallelism !== p ||
      !/^[a-f0-9]{32}$/.test(salt ?? '') ||
      !/^[a-f0-9]{128}$/.test(encoded ?? '') ||
      extra !== undefined
    )
      return false;
    const actual = await derive(password, salt);
    return timingSafeEqual(actual, Buffer.from(encoded, 'hex'));
  }
}
