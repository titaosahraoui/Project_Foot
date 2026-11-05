import { z } from "zod";
import { displayNameSchema } from "../../../user";

/** A Pitch Owner account as Admins see it. Never carries a password or its hash. */
export const pitchOwnerAccountSchema = z.object({
  // Not .uuid(): the dev seed's owners have ids like "owner001-0000-4000-8000-...", which are not hex.
  id: z.string().min(1),
  email: z.string().email(),
  displayName: displayNameSchema,
  createdAt: z.string(),
  mustChangePassword: z.boolean(),
});
export type PitchOwnerAccount = z.infer<typeof pitchOwnerAccountSchema>;

/** Admin input. No password here: FootConnect generates a temporary one and the owner replaces it at first sign-in. */
export const createPitchOwnerSchema = z
  .object({
    email: z.string().trim().email(),
    displayName: displayNameSchema,
  })
  .strict();
export type CreatePitchOwnerDto = z.infer<typeof createPitchOwnerSchema>;

/** The new account and its temporary password, which is shown to the Admin once and never returned again. */
export const createPitchOwnerResponseSchema = z.object({
  pitchOwner: pitchOwnerAccountSchema,
  temporaryPassword: z.string(),
});
export type CreatePitchOwnerResponse = z.infer<typeof createPitchOwnerResponseSchema>;

/** Every Pitch Owner account, newest first, for the Admin's Pitch Owners page. */
export const pitchOwnerListResponseSchema = z.object({
  pitchOwners: z.array(pitchOwnerAccountSchema),
});
export type PitchOwnerListResponse = z.infer<typeof pitchOwnerListResponseSchema>;

/** A reset returns the same thing as a creation: the account and a new temporary password, shown once. */
export const resetPitchOwnerPasswordResponseSchema = createPitchOwnerResponseSchema;
export type ResetPitchOwnerPasswordResponse = CreatePitchOwnerResponse;
