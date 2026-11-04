import { z } from "zod";
import { passwordSchema } from "../../auth";

/** Replace the password. The current one must be given, and the new one must differ from it. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((input) => input.currentPassword !== input.newPassword, {
    message: "New password must be different from the current password",
    path: ["newPassword"],
  });
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
