import { randomUUID } from "node:crypto";
import type { MatchFormat, MatchStatus } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { withTransaction } from "../lib/transaction";
import * as matchesRepo from "../modules/matches/matches.repository";
import { verifyMatchResult } from "../modules/matches/result-verification";
import { SUPPORTED_FORMATIONS } from "../modules/teams/lineup-rules";

/**
 * Teams, saved Lineups and matches written straight to the database, for tests of what happens
 * from kick-off to a Verified Result. Everything belongs to users this file creates, so
 * `clearMatchWorld` removes it all. The test Promotions command plays its matches with them too.
 */

const HOUR_MS = 3_600_000;
const createdUserIds: string[] = [];
const createdTeamIds: string[] = [];

export interface TestTeam {
  id: string;
  captainId: string;
  /** The Captain first. */
  playerIds: string[];
}

export async function createTestPlayers(
  count: number,
  rating?: { elo: number; ratedMatches: number; division?: number | null },
): Promise<string[]> {
  const users = await prisma.user.createManyAndReturn({
    data: Array.from({ length: count }, (_, i) => ({
      email: `world_${randomUUID()}@test.com`,
      passwordHash: "unused",
      displayName: `Player ${i + 1}`,
      roles: ["PLAYER" as const],
    })),
    select: { id: true },
  });
  const ids = users.map((user) => user.id);
  createdUserIds.push(...ids);
  if (rating) await setPlayerRatings(ids, rating);
  return ids;
}

export async function setPlayerRatings(
  userIds: string[],
  { elo, ratedMatches, division = null }: { elo: number; ratedMatches: number; division?: number | null },
): Promise<void> {
  await prisma.playerRating.deleteMany({ where: { userId: { in: userIds } } });
  await prisma.playerRating.createMany({
    data: userIds.map((userId) => ({ userId, rating: elo, matchesPlayed: ratedMatches, division })),
  });
}

/** A Team of the given Players, the first its Captain. Unranked unless `rating` says otherwise. */
export async function createTestTeam(
  playerIds: string[],
  rating: { elo: number; matchesPlayed: number; division?: number | null } = { elo: 1000, matchesPlayed: 0 },
): Promise<TestTeam> {
  const team = await prisma.team.create({
    data: {
      name: `Team ${randomUUID().slice(0, 8)}`,
      members: {
        create: playerIds.map((userId, i) => ({ userId, role: i === 0 ? "CAPTAIN" : "MEMBER" })),
      },
      rating: {
        create: {
          rating: rating.elo,
          matchesPlayed: rating.matchesPlayed,
          wins: rating.matchesPlayed,
          division: rating.division ?? null,
        },
      },
    },
  });
  createdTeamIds.push(team.id);
  return { id: team.id, captainId: playerIds[0]!, playerIds };
}

/** The Team's saved Lineup for a Format, its Players in formation order. */
export async function saveTestLineup(
  team: TestTeam,
  changedAt: Date,
  { format = "FIVE_A_SIDE", playerIds = team.playerIds }: { format?: MatchFormat; playerIds?: string[] } = {},
): Promise<void> {
  const formation = SUPPORTED_FORMATIONS[format];
  await prisma.teamLineup.deleteMany({ where: { teamId: team.id, format } });
  await prisma.teamLineup.create({
    data: {
      teamId: team.id,
      format,
      formationCode: formation.formationCode,
      updatedById: team.captainId,
      updatedAt: changedAt,
      slots: {
        create: playerIds
          .slice(0, formation.playerCount)
          .map((userId, i) => ({ userId, positionCode: formation.positions[i]!, sortOrder: i })),
      },
    },
  });
}

/** The Lineup a Captain submitted for a match. */
export async function submitTestLineup(matchId: string, team: TestTeam, playerIds = team.playerIds): Promise<void> {
  const formation = SUPPORTED_FORMATIONS.FIVE_A_SIDE;
  const users = await prisma.user.findMany({
    where: { id: { in: playerIds } },
    select: { id: true, displayName: true, avatarUrl: true, position: true },
  });
  const byId = new Map(users.map((user) => [user.id, user]));
  await prisma.matchLineupSnapshot.create({
    data: {
      matchId,
      teamId: team.id,
      formationCode: formation.formationCode,
      submittedById: team.captainId,
      players: {
        create: playerIds.map((userId, i) => ({
          userId,
          displayName: byId.get(userId)!.displayName,
          avatarUrl: byId.get(userId)!.avatarUrl,
          primaryPosition: byId.get(userId)!.position,
          positionCode: formation.positions[i]!,
          sortOrder: i,
        })),
      },
    },
  });
}

/** A 5v5 challenge around Hydra, ready for `home`'s Captain to request a Booking for that hour. */
export async function createAcceptedChallenge(home: TestTeam, away: TestTeam, startAt: Date): Promise<string> {
  const window = { startAt, endAt: new Date(startAt.getTime() + HOUR_MS) };
  const availability = (team: TestTeam) =>
    prisma.teamAvailability.create({
      data: {
        ...window,
        teamId: team.id,
        createdById: team.captainId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        expiresAt: startAt,
        status: "MATCHED",
      },
    });
  const challenge = await prisma.matchChallenge.create({
    data: {
      ...window,
      challengerTeamId: home.id,
      opponentTeamId: away.id,
      challengerAvailabilityId: (await availability(home)).id,
      opponentAvailabilityId: (await availability(away)).id,
      organizerUserId: home.captainId,
      format: "FIVE_A_SIDE",
      originLat: 36.75,
      originLng: 3.05,
      radiusKm: 15,
      status: "ACCEPTED",
      responseDeadline: startAt,
      bookingDeadline: new Date(startAt.getTime() - 2 * HOUR_MS),
    },
  });
  return challenge.id;
}

/** A match on a Pitch of its own, its Booking played and both outcomes accepted. */
export async function createTestMatch(
  home: TestTeam,
  away: TestTeam,
  {
    startAt = new Date(Date.now() - 3 * HOUR_MS),
    status = "AWAITING_RESULTS",
    format = "FIVE_A_SIDE",
  }: { startAt?: Date; status?: MatchStatus; format?: MatchFormat } = {},
): Promise<string> {
  const endAt = new Date(startAt.getTime() + HOUR_MS);
  const owner = await prisma.user.create({
    data: {
      email: `world_owner_${randomUUID()}@test.com`,
      passwordHash: "unused",
      displayName: "Pitch Owner",
      roles: ["PITCH_OWNER"],
    },
  });
  createdUserIds.push(owner.id);
  const pitch = await prisma.pitch.create({
    data: {
      ownerId: owner.id,
      name: "Test Pitch",
      address: "Hydra",
      city: "Algiers",
      lat: 36.75,
      lng: 3.05,
      surface: "ARTIFICIAL_TURF",
      isActive: false, // nobody can book it
      currency: "DZD",
    },
  });
  const window = (team: TestTeam) =>
    prisma.teamAvailability.create({
      data: {
        teamId: team.id,
        createdById: team.captainId,
        startAt,
        endAt,
        format,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: startAt,
        // Not OPEN, so one Team can have matches that overlap.
        status: "EXPIRED",
      },
    });
  const challenge = await prisma.matchChallenge.create({
    data: {
      challengerTeamId: home.id,
      opponentTeamId: away.id,
      challengerAvailabilityId: (await window(home)).id,
      opponentAvailabilityId: (await window(away)).id,
      organizerUserId: home.captainId,
      format,
      startAt,
      endAt,
      originLat: 36.75,
      originLng: 3.05,
      radiusKm: 10,
      responseDeadline: startAt,
      status: "ACCEPTED",
    },
  });
  const booking = await prisma.booking.create({
    data: {
      pitchId: pitch.id,
      challengeId: challenge.id,
      organizerUserId: home.captainId,
      challengerTeamId: home.id,
      opponentTeamId: away.id,
      startAt,
      endAt,
      priceAmountMinor: 400000,
      currency: "DZD",
      status: "CONFIRMED",
      ownerResponseDeadline: startAt,
    },
  });
  await prisma.bookingOutcomeReport.create({
    data: {
      bookingId: booking.id,
      ownerId: owner.id,
      reportedAt: endAt,
      teamOutcomes: {
        create: [home, away].map((team) => ({
          bookingId: booking.id,
          teamId: team.id,
          type: "COMPLETED" as const,
          state: "ACCEPTED" as const,
          responseDeadline: endAt,
        })),
      },
    },
  });
  const match = await prisma.match.create({
    data: {
      bookingId: booking.id,
      homeTeamId: home.id,
      awayTeamId: away.id,
      homeCaptainId: home.captainId,
      awayCaptainId: away.captainId,
      pitchOwnerId: owner.id,
      startAt,
      endAt,
      format,
      status,
      participants: {
        create: [
          { teamId: home.id, captainId: home.captainId, role: "HOME" },
          { teamId: away.id, captainId: away.captainId, role: "AWAY" },
        ],
      },
    },
  });
  return match.id;
}

/** Takes a match to its Verified Result the way every real path does. */
export async function verifyTestMatch(
  matchId: string,
  [homeScore, awayScore]: [home: number, away: number],
  now = new Date(),
  /** Runs once everything is written, with the transaction still open. */
  beforeCommit?: () => Promise<void>,
): Promise<void> {
  await withTransaction(async (tx) => {
    const match = (await matchesRepo.findMatchWithConsensus(matchId, tx))!;
    const { outcome } = await verifyMatchResult(
      { match, score: { homeScore, awayScore }, method: "UNANIMOUS", now },
      tx,
    );
    if (outcome !== "VERIFIED") throw new Error(`Expected a Verified Result, got ${outcome}`);
    await beforeCommit?.();
  });
}

/** Removes everything this file created. Matches, Lineups and ratings go with their Teams and Players. */
export async function clearMatchWorld(): Promise<void> {
  await prisma.team.deleteMany({ where: { id: { in: createdTeamIds.splice(0) } } });
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds.splice(0) } } });
}
