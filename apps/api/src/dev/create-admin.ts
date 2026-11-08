import { z } from "zod";
import { displayNameSchema, passwordSchema } from "@footconnect/shared";
import { bootstrapAdminAccount, type BootstrapAdminResult } from "../modules/auth/auth.service";

const bootstrapAdminInputSchema = z.object({
  email: z.string().trim().email(),
  displayName: displayNameSchema,
  password: passwordSchema,
});

export type BootstrapAdminInput = z.input<typeof bootstrapAdminInputSchema>;
export type { BootstrapAdminResult };

/** Command-line entry for the first Admin: validates the arguments, then the auth module does the work. */
export async function bootstrapAdmin(input: BootstrapAdminInput): Promise<BootstrapAdminResult> {
  return bootstrapAdminAccount(bootstrapAdminInputSchema.parse(input));
}
