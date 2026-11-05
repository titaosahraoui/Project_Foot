import { describe, expect, it } from "vitest";
import { generateTemporaryPassword, hashPassword, verifyPassword } from "./password";

describe("temporary passwords", () => {
  it("are at least 12 characters and avoid look-alike characters", () => {
    const password = generateTemporaryPassword();

    expect(password.length).toBeGreaterThanOrEqual(12);
    // No 0/O, 1/I/l or i/o: the password is read out over the phone.
    expect(password).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789]+$/);
  });

  it("are different from one another", () => {
    const passwords = new Set(Array.from({ length: 50 }, () => generateTemporaryPassword()));

    expect(passwords.size).toBe(50);
  });
});

describe("password hashing", () => {
  it("produces a hash that differs from the plaintext", async () => {
    const hash = await hashPassword("s3cret-password");
    expect(hash).not.toBe("s3cret-password");
    expect(hash.length).toBeGreaterThan(0);
  });

  it("verifies a correct password", async () => {
    const hash = await hashPassword("s3cret-password");
    expect(await verifyPassword(hash, "s3cret-password")).toBe(true);
  });

  it("rejects an incorrect password", async () => {
    const hash = await hashPassword("s3cret-password");
    expect(await verifyPassword(hash, "wrong-password")).toBe(false);
  });
});
