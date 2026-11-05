import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../lib/prisma";
import { verifyPassword } from "../lib/password";
import { disconnectTestDependencies } from "../test/integration-helpers";
import { bootstrapAdmin } from "./create-admin";

const EMAIL = "bootstrap-admin@footconnect.test";
const PASSWORD = "a-long-enough-password";

beforeEach(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { email: EMAIL } });
  await disconnectTestDependencies();
});

describe("bootstrapAdmin (integration)", () => {
  it("creates an Admin who does not have to change their password", async () => {
    const result = await bootstrapAdmin(prisma, {
      email: EMAIL,
      displayName: "First Admin",
      password: PASSWORD,
    });

    expect(result).toBe("created");
    const user = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(user.roles).toEqual(["ADMIN"]);
    expect(user.mustChangePassword).toBe(false);
    expect(user.displayName).toBe("First Admin");
    await expect(verifyPassword(user.passwordHash, PASSWORD)).resolves.toBe(true);
  });

  it("does nothing when that Admin already exists", async () => {
    await bootstrapAdmin(prisma, { email: EMAIL, displayName: "First Admin", password: PASSWORD });
    const before = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });

    const result = await bootstrapAdmin(prisma, {
      email: EMAIL,
      displayName: "Someone Else",
      password: "another-long-password",
    });

    expect(result).toBe("already-exists");
    const after = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
    expect(after.passwordHash).toBe(before.passwordHash);
    expect(after.displayName).toBe("First Admin");
  });

  it.each(["PLAYER", "PITCH_OWNER"] as const)(
    "refuses an email that belongs to a %s",
    async (role) => {
      await prisma.user.create({
        data: { email: EMAIL, displayName: "Existing", passwordHash: "x", roles: [role] },
      });

      await expect(
        bootstrapAdmin(prisma, { email: EMAIL, displayName: "Admin", password: PASSWORD }),
      ).rejects.toThrow(/not an Admin/);

      const user = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
      expect(user.roles).toEqual([role]);
    },
  );

  it("rejects a password shorter than the rule every account is held to", async () => {
    await expect(
      bootstrapAdmin(prisma, { email: EMAIL, displayName: "Admin", password: "short" }),
    ).rejects.toThrow();
    expect(await prisma.user.count({ where: { email: EMAIL } })).toBe(0);
  });
});
