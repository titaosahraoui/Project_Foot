import type {
  CreateGameOptionInput,
  GameOption,
  UpdateGameOptionInput,
} from "@footconnect/shared";
import type { GameOption as GameOptionRecord } from "@prisma/client";
import { isUniqueViolation } from "../../../lib/prisma";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as pitchRepo from "../pitches.repository";
import * as repo from "./game-options.repository";

const DUPLICATE_ACTIVE_OPTION_MESSAGE =
  "An active Game Option already exists for this Format and Duration";

function toGameOption(o: GameOptionRecord): GameOption {
  return {
    id: o.id,
    pitchId: o.pitchId,
    format: o.format,
    durationMinutes: o.durationMinutes,
    price: { amountMinor: o.priceAmountMinor, currency: (o.currency as "DZD") ?? "DZD" },
    isActive: o.isActive,
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
  };
}

async function requireOwnedPitch(userId: string, pitchId: string): Promise<void> {
  const pitch = await pitchRepo.findPitchById(pitchId);
  if (!pitch) throw new HttpError(404, "Pitch not found");
  if (pitch.ownerId !== userId) {
    throw new HttpError(403, "Only the pitch owner can manage game options for this pitch");
  }
}

export async function listGameOptions(userId: string, pitchId: string): Promise<GameOption[]> {
  await requireOwnedPitch(userId, pitchId);
  const options = await repo.findGameOptionsByPitch(pitchId);
  return options.map(toGameOption);
}

export async function createGameOption(
  userId: string,
  pitchId: string,
  input: CreateGameOptionInput,
): Promise<GameOption> {
  await requireOwnedPitch(userId, pitchId);

  const existing = await repo.findActiveGameOptionForFormatAndDuration(
    pitchId,
    input.format,
    input.durationMinutes,
  );
  if (existing) throw new HttpError(409, DUPLICATE_ACTIVE_OPTION_MESSAGE);

  try {
    const created = await repo.createGameOption(pitchId, {
      format: input.format,
      durationMinutes: input.durationMinutes,
      priceAmountMinor: input.price.amountMinor,
      currency: input.price.currency,
    });
    return toGameOption(created);
  } catch (error) {
    // Two concurrent creates can both pass the check above; the partial unique index settles it.
    if (isUniqueViolation(error)) throw new HttpError(409, DUPLICATE_ACTIVE_OPTION_MESSAGE);
    throw error;
  }
}

export async function updateGameOption(
  userId: string,
  pitchId: string,
  optionId: string,
  input: UpdateGameOptionInput,
): Promise<GameOption> {
  await requireOwnedPitch(userId, pitchId);

  const option = await repo.findGameOptionById(optionId);
  if (!option || option.pitchId !== pitchId) throw new HttpError(404, "Game Option not found");

  // Reactivating must not clash with another active option for the same Format and Duration.
  if (input.isActive === true && !option.isActive) {
    const clash = await repo.findActiveGameOptionForFormatAndDuration(
      pitchId,
      option.format,
      option.durationMinutes,
    );
    if (clash) throw new HttpError(409, DUPLICATE_ACTIVE_OPTION_MESSAGE);
  }

  try {
    const updated = await repo.updateGameOption(optionId, {
      priceAmountMinor: input.price?.amountMinor,
      isActive: input.isActive,
    });
    return toGameOption(updated);
  } catch (error) {
    if (isUniqueViolation(error)) throw new HttpError(409, DUPLICATE_ACTIVE_OPTION_MESSAGE);
    throw error;
  }
}

export async function findGameOptionById(
  pitchId: string,
  optionId: string,
  tx?: RepositoryContext,
): Promise<GameOption | null> {
  const option = await repo.findGameOptionById(optionId, tx);
  if (!option || option.pitchId !== pitchId) return null;
  return toGameOption(option);
}
