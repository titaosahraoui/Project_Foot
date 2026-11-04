import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import type {
  AuthResponse,
  ClientSurface,
  RegisterInput,
  UserRole,
} from "@footconnect/shared";
import { prisma } from "../lib/prisma";

const defaultPassword = "password123";

export function uniqueEmail(prefix: string): string {
  return `${prefix}_${randomUUID()}@test.com`;
}

/** The app a test account signs in from: Players use mobile, everyone else the web dashboard. */
export function surfaceForRoles(roles: readonly UserRole[]): ClientSurface {
  return roles.includes("PLAYER") ? "mobile" : "web";
}

export function authHeader(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

export async function registerTestUser(
  app: Express,
  overrides: Partial<RegisterInput> = {},
): Promise<Pick<AuthResponse, "accessToken" | "user">> {
  const input: RegisterInput = {
    email: uniqueEmail("user"),
    password: defaultPassword,
    displayName: "Test User",
    ...overrides,
  };
  const response = await request(app)
    .post("/api/v1/auth/register")
    .send({ ...input, surface: "mobile" });

  if (response.status !== 201) {
    throw new Error(
      `Test user registration failed with status ${response.status}`,
    );
  }

  return response.body as Pick<AuthResponse, "accessToken" | "user">;
}

/**
 * Test-only fixture helper to create a user with specific elevated roles.
 *
 * Public registration intentionally does not allow clients to assign their own
 * roles (defaults strictly to `[PLAYER]`). In integration tests, users requiring
 * elevated roles (such as `PITCH_OWNER` or `ADMIN`) must be registered first through
 * the standard registration endpoint and then have their roles mutated directly
 * in the database fixture before re-authenticating to receive an access token that
 * reflects the elevated roles.
 */
export async function createTestUserWithRoles(
  app: Express,
  roles: UserRole[],
  overrides: Partial<RegisterInput> = {},
): Promise<Pick<AuthResponse, "accessToken" | "user">> {
  const input: RegisterInput = {
    email: uniqueEmail("user"),
    password: defaultPassword,
    displayName: "Test User",
    ...overrides,
  };
  const registered = await registerTestUser(app, input);

  await prisma.user.update({
    where: { id: registered.user.id },
    data: { roles },
  });

  const loginResponse = await request(app)
    .post("/api/v1/auth/login")
    .send({
      email: input.email,
      password: input.password,
      surface: surfaceForRoles(roles),
    });

  if (loginResponse.status !== 200) {
    throw new Error(
      `Test user login after role fixture mutation failed with status ${loginResponse.status}`,
    );
  }

  return loginResponse.body as Pick<AuthResponse, "accessToken" | "user">;
}

export async function disconnectTestDependencies(): Promise<void> {
  await prisma.$disconnect();
}

/**
 * The body the dashboard's "Create New Pitch" form sends (apps/web/src/app/pitches/new/page.tsx).
 * Keeping it verbatim is what makes the create-pitch checks a test of the form and the shared schema agreeing.
 */
export const dashboardCreatePitchBody = {
  name: "Arena Hub",
  address: "Route de Chéraga",
  city: "Algiers",
  lat: 36.7538,
  lng: 3.0588,
  surface: "ARTIFICIAL_TURF",
  format: "SEVEN_A_SIDE",
  hourlyRate: { amountMinor: 400000, currency: "DZD" },
  amenities: ["SHOWERS", "LIGHTING", "PARKING"],
  photos: [],
};
