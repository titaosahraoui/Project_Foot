import type { User } from "@prisma/client";
import {
  authUserSchema,
  pitchOwnerAccountSchema,
  toApproximateArea,
  type AuthUser,
  type PitchOwnerAccount,
  type PushSwitches,
  type UpdateProfileInput,
  type UpdatePushSwitchesDto,
} from "@footconnect/shared";
import type { RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import { assertCitiesOpen } from "../cities/cities.service";
import * as repo from "./users.repository";

/** Stands in for what a Player wrote where the text can't be empty, once their account is deleted. */
export const ERASED_TEXT = "Removed because the account was deleted.";

/** Map a Prisma User to the public, safe-to-expose shape. Reused by the auth module. */
export function toAuthUser(u: User): AuthUser {
  return authUserSchema.parse({
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    roles: u.roles,
    mustChangePassword: u.mustChangePassword,
    skillLevel: u.skillLevel,
    position: u.position,
    lat: u.lat,
    lng: u.lng,
    bio: u.bio,
    avatarUrl: u.avatarUrl,
    cities: u.cities,
    playerCode: u.roles.includes("PLAYER") ? u.playerCode : null,
    createdAt: u.createdAt.toISOString(),
  });
}

/** Admin view of a Pitch Owner account. Never carries the password or its hash. */
export function toPitchOwnerAccount(u: User): PitchOwnerAccount {
  return pitchOwnerAccountSchema.parse({
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    createdAt: u.createdAt.toISOString(),
    mustChangePassword: u.mustChangePassword,
  });
}

export async function getProfile(userId: string): Promise<AuthUser> {
  const user = await repo.findById(userId);
  if (!user) throw new HttpError(404, "User not found");
  return toAuthUser(user);
}

export async function updateProfile(userId: string, input: UpdateProfileInput): Promise<AuthUser> {
  assertCitiesOpen(input.cities ?? []);
  // The exact position is never stored.
  const position =
    input.lat != null && input.lng != null ? toApproximateArea({ lat: input.lat, lng: input.lng }) : {};
  const user = await repo.updateProfile(userId, { ...input, ...position });
  return toAuthUser(user);
}

/** Which pushes each of these accounts wants. */
export async function getPushSwitches(userIds: string[]): Promise<Map<string, PushSwitches>> {
  const users = await repo.findPushSwitches(userIds);
  return new Map(
    users.map((user) => [
      user.id,
      {
        challengesAndBookings: user.pushChallengesAndBookings,
        matchDay: user.pushMatchDay,
        results: user.pushResults,
        teams: user.pushTeams,
      },
    ]),
  );
}

export function updatePushSwitches(userId: string, input: UpdatePushSwitchesDto): Promise<void> {
  return repo.updatePushSwitches(userId, input);
}

/** The Player this code belongs to, or null. A deleted Player's code finds nobody. */
export function findPlayerByCode(playerCode: string): Promise<{ id: string } | null> {
  return repo.findPlayerByCode(playerCode);
}

/**
 * Which of these accounts their Player has deleted. Their rows stay (ADR 0008). In a transaction
 * the answer holds until it ends, so ask before locking or reading anything a deletion changes.
 */
export async function getDeletedUserIds(
  userIds: string[],
  tx?: RepositoryContext,
): Promise<Set<string>> {
  return new Set(await repo.findDeletedIds(userIds, tx));
}

/**
 * For what a Player may only have one of: their commands follow each other, and a deletion waits.
 * Take it before any other lock, like a deletion does.
 */
export async function lockUser(userId: string, tx: RepositoryContext): Promise<void> {
  if (!(await repo.lockUser(userId, tx))) throw new HttpError(401, "User no longer exists");
}
