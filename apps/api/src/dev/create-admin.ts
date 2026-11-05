import { z } from "zod";
import type { PrismaClient } from "@prisma/client";
import { passwordSchema } from "@footconnect/shared";
import { hashPassword } from "../lib/password";

const bootstrapAdminInputSchema = z.object({
  email: z.string().email(),
  displayName: z.string().trim().min(1),
  password: passwordSchema,
});

export type BootstrapAdminInput = z.input<typeof bootstrapAdminInputSchema>;
export type BootstrapAdminResult = "created" | "already-exists";

/**
 * Creates the first Admin on a fresh environment. Safe to run twice: an existing Admin is left
 * untouched. An email that belongs to a Player or Pitch Owner is refused, never promoted.
 */
export async function bootstrapAdmin(
  prisma: PrismaClient,
  input: BootstrapAdminInput,
): Promise<BootstrapAdminResult> {
  const { email, displayName, password } = bootstrapAdminInputSchema.parse(input);

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    if (existing.roles.includes("ADMIN")) return "already-exists";
    throw new Error(`${email} belongs to an account that is not an Admin; refusing to change its Role.`);
  }

  try {
    await prisma.user.create({
      data: {
        email,
        displayName,
        passwordHash: await hashPassword(password),
        roles: ["ADMIN"],
        mustChangePassword: false,
      },
    });
  } catch (error) {
    // A concurrent run created the account between the check and the insert.
    if ((error as { code?: string }).code === "P2002") return bootstrapAdmin(prisma, input);
    throw error;
  }
  return "created";
}
