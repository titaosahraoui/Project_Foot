/** The migration that gives challenges a city (Spec 19, #285), run over rows as the released API left them. */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { CITIES, cityArea, type City } from "@footconnect/shared";
import type { BookingStatus, ChallengeStatus } from "@prisma/client";
import { afterAll, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies, registerTestUser } from "../../test/integration-helpers";

const statements = readFileSync(
  resolve(__dirname, "../../../prisma/migrations/20261227120000_challenge_city/migration.sql"),
  "utf8",
)
  .replace(/^--.*$/gm, "")
  .split(";")
  .map((statement) => statement.trim())
  .filter(Boolean);

class Rollback extends Error {}

const app = createApp();
let userId = "";
const teamIds: string[] = [];

afterAll(async () => {
  await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
  await prisma.user.deleteMany({ where: { id: userId } });
  await disconnectTestDependencies();
});

const SAVED = { originLat: 36.71, originLng: 3.15, radiusKm: 10 };
const agreedIn = (city: City) => {
  const { lat, lng } = cityArea(city);
  return { city, originLat: lat, originLng: lng, radiusKm: CITIES[city].startingRadiusKm };
};

interface Case {
  name: string;
  home: City;
  window: City | null;
  status: ChallengeStatus;
  booking?: BookingStatus;
  after: ReturnType<typeof agreedIn>;
}

const cases: Case[] = [
  { name: "pending", home: "ALGIERS", window: null, status: "PENDING", after: agreedIn("ALGIERS") },
  { name: "accepted", home: "ORAN", window: null, status: "ACCEPTED", after: agreedIn("ORAN") },
  { name: "window's city first", home: "ORAN", window: "BLIDA", status: "ACCEPTED", after: agreedIn("BLIDA") },
  { name: "refused by the Pitch", home: "ALGIERS", window: null, status: "ACCEPTED", booking: "DECLINED", after: agreedIn("ALGIERS") },
  { name: "waiting", home: "ORAN", window: null, status: "ACCEPTED", booking: "PENDING_OWNER_CONFIRMATION", after: { ...SAVED, city: "ORAN", radiusKm: 20 } },
  { name: "booked", home: "ALGIERS", window: null, status: "ACCEPTED", booking: "CONFIRMED", after: { ...SAVED, city: "ALGIERS", radiusKm: 25 } },
  { name: "over", home: "BLIDA", window: null, status: "EXPIRED", after: { ...SAVED, city: "BLIDA" } },
];

it("moves challenges not yet booked to their city, and keeps the origin of the others", async () => {
  userId = (await registerTestUser(app)).user.id;
  for (const city of [...cases.map((c) => c.home), "ALGIERS" as const]) {
    teamIds.push((await prisma.team.create({ data: { name: "Before Cities", city } })).id);
  }
  const opponentId = teamIds.at(-1)!;

  let migrated: Record<string, unknown> = {};
  await prisma
    .$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe('ALTER TABLE "match_challenges" DROP COLUMN "city"');
        const pitch = await tx.pitch.create({
          data: { ownerId: userId, name: "Pitch", address: "Hydra", city: "Algiers", lat: 36.7, lng: 3.15, surface: "ARTIFICIAL_TURF" },
        });
        const ids: string[] = [];
        for (const [i, c] of cases.entries()) {
          const startAt = new Date(Date.UTC(2030, 0, 1 + i, 18));
          const endAt = new Date(Date.UTC(2030, 0, 1 + i, 20));
          const windowIn = async (teamId: string, city: City | null) =>
            (
              await tx.teamAvailability.create({
                data: { teamId, createdById: userId, startAt, endAt, format: "FIVE_A_SIDE", ...SAVED, city, status: "MATCHED", expiresAt: startAt },
              })
            ).id;
          const id = `before-challenge-city-${i}`;
          ids.push(id);
          await tx.$executeRaw`
            INSERT INTO "match_challenges"
              ("id", "challengerTeamId", "opponentTeamId", "challengerAvailabilityId", "opponentAvailabilityId", "organizerUserId",
               "format", "startAt", "endAt", "originLat", "originLng", "radiusKm", "responseDeadline", "status", "updatedAt")
            VALUES (${id}, ${teamIds[i]}, ${opponentId}, ${await windowIn(teamIds[i]!, c.window)}, ${await windowIn(opponentId, "ALGIERS")}, ${userId},
               'FIVE_A_SIDE', ${startAt}, ${endAt}, ${SAVED.originLat}, ${SAVED.originLng}, ${SAVED.radiusKm}, ${startAt}, ${c.status}::"ChallengeStatus", now())`;
          if (c.booking) {
            await tx.booking.create({
              data: {
                pitchId: pitch.id, challengeId: id, organizerUserId: userId, challengerTeamId: teamIds[i]!, opponentTeamId: opponentId,
                startAt, endAt, priceAmountMinor: 400000, status: c.booking, ownerResponseDeadline: startAt,
              },
            });
          }
        }

        for (const statement of statements) await tx.$executeRawUnsafe(statement);

        const rows = await tx.matchChallenge.findMany({
          where: { id: { in: ids } },
          select: { id: true, city: true, originLat: true, originLng: true, radiusKm: true },
        });
        migrated = Object.fromEntries(
          cases.map((c, i) => {
            const { id: _id, ...row } = rows.find((r) => r.id === ids[i])!;
            return [c.name, row];
          }),
        );
        throw new Rollback();
      },
      { timeout: 20_000 },
    )
    .catch((error) => {
      if (!(error instanceof Rollback)) throw error;
    });

  expect(migrated).toEqual(Object.fromEntries(cases.map((c) => [c.name, c.after])));
});
