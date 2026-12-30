import { randomUUID } from "node:crypto";
import type { TournamentPlaces } from "@footconnect/shared";
import { addDays, dayOf, startOfDay } from "../lib/algiers-day";
import { prisma } from "../lib/prisma";
import { proposeSchedule } from "../modules/tournaments/schedule";
import type { TestTeam } from "./match-world";

/** Tournaments and Entries written straight to the database, for tests of what happens after publishing. */

const HOUR_MS = 3_600_000;
const TODAY = dayOf(new Date());
/** An hour in Algiers, `days` after today. */
export const algiersTime = (days: number, hour: number) =>
  new Date(startOfDay(addDays(TODAY, days)).getTime() + hour * HOUR_MS);
/** The first evening, in days after today. A tournament with 8 places takes five. */
export const FIRST_DAY = 5;

/** Published on a Pitch of its own, open every day from 08:00 to 23:00, from 18:00 to 22:00. */
export async function createTestTournament(
  ownerId: string,
  { places = 8 as TournamentPlaces, firstDay = FIRST_DAY, name = "Hydra Cup" } = {},
) {
  const pitch = await prisma.pitch.create({
    data: {
      ownerId,
      name: `Hydra ${randomUUID().slice(0, 8)}`,
      address: "Hydra",
      city: "Algiers",
      lat: 36.75,
      lng: 3.05,
      surface: "ARTIFICIAL_TURF",
      availabilityRules: {
        create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startMinute: 480, endMinute: 1380 })),
      },
      gameOptions: { create: { format: "FIVE_A_SIDE", durationMinutes: 60, priceAmountMinor: 400_000 } },
    },
    include: { gameOptions: true },
  });
  const matches = proposeSchedule({
    places,
    durationMinutes: 60,
    pitches: [{ id: pitch.id, bufferMinutes: 0 }],
    days: Array.from({ length: places === 8 ? 5 : 12 }, (_, i) => addDays(TODAY, firstDay + i)),
    startMinute: 18 * 60,
    endMinute: 22 * 60,
    notBefore: new Date(),
    isFree: () => true,
  });
  const { id } = await prisma.tournament.create({
    data: {
      hostId: ownerId,
      pitchOwnerId: ownerId,
      city: "ALGIERS",
      name,
      format: "FIVE_A_SIDE",
      durationMinutes: 60,
      places,
      entryFeeAmountMinor: 500_000,
      prize: "50 000 DZD",
      closesAt: algiersTime(firstDay - 3, 12),
      matches: { createMany: { data: matches } },
    },
  });
  return { id, pitchId: pitch.id, gameOptionId: pitch.gameOptions[0]!.id, matches };
}

/** Entries straight in the database, in the order of the Teams. */
export async function enterTestTeams(
  tournamentId: string,
  teams: TestTeam[],
  state: "ASKED" | "ACCEPTED" = "ACCEPTED",
): Promise<string[]> {
  const entries = await prisma.tournamentEntry.createManyAndReturn({
    data: teams.map((team) => ({
      tournamentId,
      teamId: team.id,
      state,
      askedAt: new Date(),
      acceptedAt: state === "ACCEPTED" ? new Date() : null,
    })),
  });
  return teams.map((team) => entries.find((entry) => entry.teamId === team.id)!.id);
}

export async function closeTestEntries(id: string): Promise<void> {
  await prisma.tournament.update({ where: { id }, data: { closesAt: new Date(Date.now() - 1000) } });
}
