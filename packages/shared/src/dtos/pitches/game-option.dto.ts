import { z } from "zod";
import { matchFormatSchema } from "../../domain";
import { moneySchema } from "../../domain";

/** Game Option durations: 30-minute steps from 30 to 180 minutes. */
export const gameOptionDurationSchema = z
  .number()
  .int()
  .min(30)
  .max(180)
  .refine((minutes) => minutes % 30 === 0, {
    message: "Duration must be a multiple of 30 minutes",
  });

export const gameOptionSchema = z.object({
  id: z.string().uuid(),
  pitchId: z.string().uuid(),
  format: matchFormatSchema,
  durationMinutes: z.number().int(),
  price: moneySchema,
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type GameOption = z.infer<typeof gameOptionSchema>;

export const createGameOptionSchema = z
  .object({
    format: matchFormatSchema,
    durationMinutes: gameOptionDurationSchema,
    price: moneySchema,
  })
  .strict();
export type CreateGameOptionInput = z.infer<typeof createGameOptionSchema>;
export type CreateGameOptionDto = CreateGameOptionInput;

/** Only price and the active flag can change. Format and Duration are fixed: strict parsing rejects them. */
export const updateGameOptionSchema = z
  .object({
    price: moneySchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((input) => input.price !== undefined || input.isActive !== undefined, {
    message: "Provide a price or isActive to update",
  });
export type UpdateGameOptionInput = z.infer<typeof updateGameOptionSchema>;
export type UpdateGameOptionDto = UpdateGameOptionInput;
