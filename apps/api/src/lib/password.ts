import { randomInt } from "node:crypto";
import argon2 from "argon2";

/** Letters and digits, minus look-alikes (0/O, 1/I/l, i/o): temporary passwords are read out over the phone. */
const TEMPORARY_PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

/** Twelve characters from that alphabet is about 69 bits: long enough, and short enough to read out. */
const TEMPORARY_PASSWORD_LENGTH = 12;

/** A random password for an account whose owner must replace it at first sign-in. */
export function generateTemporaryPassword(): string {
  let password = "";
  for (let i = 0; i < TEMPORARY_PASSWORD_LENGTH; i++) {
    password += TEMPORARY_PASSWORD_ALPHABET.charAt(randomInt(TEMPORARY_PASSWORD_ALPHABET.length));
  }
  return password;
}

/** Hash a plaintext password with argon2id. */
export function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain);
}

/** Verify a plaintext password against an argon2 hash. No password matches an account without one. */
export async function verifyPassword(hash: string | null, plain: string): Promise<boolean> {
  if (hash === null) return false;
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}
