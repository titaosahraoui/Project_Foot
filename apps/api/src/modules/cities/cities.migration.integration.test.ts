/** The migration that ships cities (Spec 19, #283), run over rows as the released API left them. */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { toApproximateArea } from "@footconnect/shared";
import { afterAll, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies, registerTestUser } from "../../test/integration-helpers";

const statements = readFileSync(
  resolve(__dirname, "../../../prisma/migrations/20261226120000_cities/migration.sql"),
  "utf8",
)
  .replace(/^--.*$/gm, "")
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean);

class Rollback extends Error {}

const app = createApp();
const userIds: string[] = [];
let teamId = "";

afterAll(async () => {
  await prisma.team.deleteMany({ where: { id: teamId } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  await disconnectTestDependencies();
});

it("makes existing Teams Algiers, leaves Players without cities, and rounds their positions as the API does", async () => {
  // Halfway values included, on both sides of zero: the two roundings must agree on them.
  const positions = [
    { lat: 36.7538, lng: 3.0588 },
    { lat: 35.6971, lng: -0.6308 },
    { lat: 0.125, lng: -0.125 },
    { lat: 0.375, lng: -0.375 },
    null,
  ];
  for (const _ of positions) userIds.push((await registerTestUser(app)).user.id);
  const team = await prisma.team.create({ data: { name: "Before Cities", lat: 35.6971, lng: -0.6308 } });
  teamId = team.id;

  let migrated: { players: unknown[]; team: unknown; window: unknown } | undefined;
  await prisma
    .$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('ALTER TABLE "users" DROP COLUMN "cities"');
        await tx.$executeRawUnsafe('ALTER TABLE "teams" DROP COLUMN "city"');
        await tx.$executeRawUnsafe('ALTER TABLE "team_availabilities" DROP COLUMN "city"');
        await tx.$executeRawUnsafe('ALTER TABLE "match_challenges" DROP COLUMN "city"');
        await tx.$executeRawUnsafe('ALTER TABLE "tournaments" DROP COLUMN "city"');
        await tx.$executeRawUnsafe('DROP TYPE "City"');
        for (const [i, position] of positions.entries()) {
          await tx.$executeRaw`UPDATE "users" SET "lat" = ${position?.lat ?? null}, "lng" = ${position?.lng ?? null} WHERE "id" = ${userIds[i]}`;
        }
        await tx.$executeRaw`
          INSERT INTO "team_availabilities"
            ("id", "teamId", "createdById", "startAt", "endAt", "format", "originLat", "originLng", "expiresAt", "updatedAt")
          VALUES ('before-cities', ${teamId}, ${userIds[0]}, now(), now() + interval '1 hour', 'FIVE_A_SIDE', 36.7538, 3.0588, now(), now())`;

        for (const statement of statements) await tx.$executeRawUnsafe(statement);

        const users = await tx.user.findMany({ where: { id: { in: userIds } } });
        migrated = {
          players: userIds.map((id) => {
            const { lat, lng, cities } = users.find((user) => user.id === id)!;
            return { lat, lng, cities };
          }),
          team: await tx.team.findUnique({ where: { id: teamId }, select: { city: true, lat: true, lng: true } }),
          window: await tx.teamAvailability.findUnique({ where: { id: "before-cities" }, select: { city: true } }),
        };
        throw new Rollback();
      },
      { timeout: 20_000 },
    )
    .catch((error) => {
      if (!(error instanceof Rollback)) throw error;
    });

  expect(migrated).toEqual({
    players: positions.map((position) => ({
      ...(position ? toApproximateArea(position) : { lat: null, lng: null }),
      cities: [],
    })),
    team: { city: "ALGIERS", lat: 35.6971, lng: -0.6308 },
    window: { city: null },
  });
});
