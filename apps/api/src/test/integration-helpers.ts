import { randomUUID } from "node:crypto";
import type { Express } from "express";
import {
  STARTING_ELO,
  type AuthResponse,
  type ClientSurface,
  type FormatCode,
  type RegisterInput,
  type UserRole,
} from "@footconnect/shared";
import { signAccessToken } from "../lib/jwt";
import { hashPassword } from "../lib/password";
import { prisma } from "../lib/prisma";
import { processOutbox } from "../modules/notifications/notifications.service";
import { SUPPORTED_FORMATIONS } from "../modules/teams/lineup-rules";
import { toAuthUser } from "../modules/users/users.service";

const defaultPassword = "password123";

export function uniqueEmail(prefix: string): string {
  return `${prefix}_${randomUUID()}@test.com`;
}

/** The app a test account signs in from: Players use mobile, everyone else the desktop dashboard. */
export function surfaceForRoles(roles: readonly UserRole[]): ClientSurface {
  return roles.includes("PLAYER") ? "mobile" : "desktop";
}

export function authHeader(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

let defaultPasswordHash: Promise<string> | undefined;

/**
 * Create an account straight in the database (with a live refresh session) and sign its access
 * token in memory: no HTTP round trips, and argon2 runs once per file instead of once per user.
 * The account can still sign in through /auth/login with its password. Tests of registration
 * and login themselves call those endpoints directly.
 */
async function insertTestUser(
  roles: UserRole[],
  overrides: Partial<RegisterInput>,
): Promise<Pick<AuthResponse, "accessToken" | "user">> {
  const password = overrides.password ?? defaultPassword;
  const passwordHash =
    password === defaultPassword
      ? await (defaultPasswordHash ??= hashPassword(defaultPassword))
      : await hashPassword(password);
  const sessionId = randomUUID();
  const user = await prisma.user.create({
    data: {
      email: overrides.email ?? uniqueEmail("user"),
      displayName: overrides.displayName ?? "Test User",
      passwordHash,
      roles,
      refreshSessions: {
        create: {
          jti: sessionId,
          surface: surfaceForRoles(roles),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        },
      },
    },
  });
  return {
    user: toAuthUser(user),
    accessToken: signAccessToken({ userId: user.id, roles: user.roles, sessionId }),
  };
}

/** A Player account, as public registration would create it. */
export async function registerTestUser(
  _app: Express,
  overrides: Partial<RegisterInput> = {},
): Promise<Pick<AuthResponse, "accessToken" | "user">> {
  return insertTestUser(["PLAYER"], overrides);
}

/** An account holding the given roles (Pitch Owner and Admin accounts are never self-registered). */
export async function createTestUserWithRoles(
  _app: Express,
  roles: UserRole[],
  overrides: Partial<RegisterInput> = {},
): Promise<Pick<AuthResponse, "accessToken" | "user">> {
  return insertTestUser(roles, overrides);
}

/**
 * Create a live refresh session for an existing user and sign an access token bound to it.
 * Used by tests that provision users directly through prisma.user.create.
 */
export async function createTestSession(
  userId: string,
  roles: readonly UserRole[] = ["PLAYER"],
): Promise<string> {
  const sessionId = randomUUID();
  await prisma.refreshSession.create({
    data: {
      jti: sessionId,
      userId,
      surface: surfaceForRoles(roles),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });
  return signAccessToken({ userId, roles: [...roles], sessionId });
}

/**
 * Sets the active members' Player Elo so the Team has exactly this Strength for the Format.
 * A missing place counts as 1000, so a short roster carries the whole difference.
 */
export async function setTeamStrength(
  teamId: string,
  format: FormatCode,
  target: number,
): Promise<void> {
  const members = await prisma.teamMembership.findMany({
    where: { teamId, status: "ACTIVE" },
    select: { userId: true },
  });
  const places = SUPPORTED_FORMATIONS[format].playerCount;
  const rated = Math.min(members.length, places);
  const total = places * target - (places - rated) * STARTING_ELO;
  const ratings = members.map(({ userId }, i) => ({
    userId,
    rating: Math.floor(total / rated) + (i < total % rated ? 1 : 0),
  }));
  await prisma.$transaction(
    ratings.map(({ userId, rating }) =>
      prisma.playerRating.upsert({
        where: { userId },
        update: { rating },
        create: { userId, rating },
      }),
    ),
  );
}

export async function disconnectTestDependencies(): Promise<void> {
  await prisma.$disconnect();
}

/**
 * The body the dashboard's New Pitch form sends with its initial values (apps/desktop/src/components/pitches/NewPitchForm.tsx).
 * Keeping it verbatim is what makes the create-pitch checks a test of the form and the shared schema agreeing.
 */
export const dashboardCreatePitchBody = {
  name: "Arena Hub",
  address: "Route de Chéraga",
  city: "Algiers",
  lat: 36.7538,
  lng: 3.0588,
  surface: "ARTIFICIAL_TURF",
  gameOptions: [{ format: "SEVEN_A_SIDE", durationMinutes: 60, price: { amountMinor: 400000, currency: "DZD" } }],
  amenities: ["SHOWERS", "LIGHTING", "PARKING"],
  photos: [],
};

/**
 * Process the whole notification outbox. A single processOutbox batch only takes the oldest
 * events, and other test files sharing this worker's database leave theirs behind.
 */
export async function drainOutbox(now: Date = new Date()): Promise<void> {
  const batchSize = 200;
  for (;;) {
    const { processedCount, failedCount } = await processOutbox(batchSize, now);
    if (processedCount + failedCount < batchSize) return;
  }
}
