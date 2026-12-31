import { randomUUID } from "node:crypto";
import { Prisma, type PlayerPosition, type PrismaClient } from "@prisma/client";
import type { Queue } from "bullmq";
import { addDays, dayOf } from "../lib/algiers-day";
import { hashPassword } from "../lib/password";
import { calculateReliability } from "../modules/bookings/reliability";
import {
  resolveEventNotifications,
  type PlayerTournamentEvent,
  type PlayerTournamentPayload,
  type TournamentDrawnPayload,
  type TournamentOpenedPayload,
} from "../modules/notifications/notifications.service";
import { CITIES, cityArea, nextDivision, tournamentStageName, type DivisionLevel } from "@footconnect/shared";
import { calculateEloDelta } from "../modules/ratings/elo";
import { PlayerRatingLedger } from "../modules/ratings/ratings.service";
import { SUPPORTED_FORMATIONS } from "../modules/teams/lineup-rules";
import { proposalKey } from "../modules/tournaments/tournament-messages";
import { directBookingHistory, HISTORY_DAYS } from "./seed-history";
import { playSeedTournament, SEED_PROPOSALS, SEED_TOURNAMENTS, type SeedProposal } from "./seed-tournaments";
import {
  BACKGROUND_FIXTURES,
  CITY_FIXTURES,
  CITY_TEAM_KEYS,
  CORE_FIXTURES,
  LATE_CANCELLATION_FIXTURE,
  LOST_REQUESTS,
  NO_SHOW_FIXTURE,
  SEED_FORMAT,
  SEED_PASSWORD,
  SEED_PITCHES,
  SEED_STAFF,
  SEED_TEAMS,
  STARTING_RATING,
  TEAM_KEYS,
  playerEmail,
  playerPosition,
  type PitchKey,
  type SeedFixture,
  type SeedPitch,
  type SeedTeam,
  type TeamKey,
} from "./seed-world";

/**
 * Development reset-and-seed (spec #103).
 *
 * Empties every table and rebuilds a known world: 71 single-Role accounts, 14 Teams, 6 Pitches,
 * a verified match history, three months of Direct Bookings on the core owner's Pitches, six
 * tournaments and one live example of each stage of the competitive loop.
 *
 * History is inserted directly, because the services enforce Lead Time and deadlines and cannot
 * create matches in the past. Every Elo and reliability number is still computed by the real
 * domain functions, replaying matches in chronological order.
 */

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;
/** Africa/Algiers is UTC+1 all year. */
const ALGIERS_UTC_OFFSET_HOURS = 1;
/** Seeded in-flight deadlines sit at least this far out, so a day of testing never hits one. */
export const SEED_MIN_DEADLINE_HOURS = 48;

export function assertSeedAllowed(nodeEnv: string | undefined): void {
  if (
    (nodeEnv !== "development" && nodeEnv !== "test") ||
    process.env.VERCEL_ENV === "production"
  ) {
    throw new Error("Refusing to reset and seed: NODE_ENV must be development or test.");
  }
}

/** Removes every job from a lifecycle queue. The worker recreates the right ones on its next start. */
export async function clearLifecycleQueue(queue: Queue): Promise<void> {
  await queue.obliterate({ force: true });
}

const plus = (date: Date, ms: number) => new Date(date.getTime() + ms);
const earlier = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b);

/** A moment on the Algiers calendar day `dayOffset` days from `now`, at the given local time. */
function algiersTime(now: Date, dayOffset: number, hour: number, minute = 0): Date {
  const local = plus(now, ALGIERS_UTC_OFFSET_HOURS * HOUR_MS);
  return new Date(
    Date.UTC(
      local.getUTCFullYear(),
      local.getUTCMonth(),
      local.getUTCDate() + dayOffset,
      hour - ALGIERS_UTC_OFFSET_HOURS,
      minute,
    ),
  );
}

interface TeamCtx {
  id: string;
  def: SeedTeam;
  captainId: string;
  players: { id: string; displayName: string; avatarUrl: string; position: PlayerPosition }[];
}

interface PitchCtx {
  id: string;
  def: SeedPitch;
  ownerId: string;
  options: Map<string, { id: string; priceAmountMinor: number }>;
}

type OutcomeType = "COMPLETED" | "LATE_CANCELLATION" | "NO_SHOW";
type SubmitterRole = "HOME_CAPTAIN" | "AWAY_CAPTAIN" | "PITCH_OWNER";
type Score = [home: number, away: number];

export interface SeedSummary {
  users: number;
  teams: number;
  pitches: number;
  gameOptions: number;
  bookings: number;
  directBookings: number;
  matches: number;
  verifiedMatches: number;
  tournaments: number;
  ratingHistories: number;
  playerRatingHistories: number;
  notifications: number;
}

export interface ResetAndSeedOptions {
  now?: Date;
  nodeEnv?: string;
}

export async function resetAndSeed(
  db: PrismaClient,
  options: ResetAndSeedOptions = {},
): Promise<SeedSummary> {
  assertSeedAllowed(options.nodeEnv ?? process.env.NODE_ENV);
  const now = options.now ?? new Date();
  const worldCreatedAt = algiersTime(now, -HISTORY_DAYS - 7, 10);
  const passwordHash = await hashPassword(SEED_PASSWORD);

  const users: Prisma.UserCreateManyInput[] = [];
  const pitches: Prisma.PitchCreateManyInput[] = [];
  const gameOptions: Prisma.GameOptionCreateManyInput[] = [];
  const availabilityRules: Prisma.PitchAvailabilityRuleCreateManyInput[] = [];
  const pitchBlocks: Prisma.PitchBlockCreateManyInput[] = [];
  const teams: Prisma.TeamCreateManyInput[] = [];
  const memberships: Prisma.TeamMembershipCreateManyInput[] = [];
  const lineups: Prisma.TeamLineupCreateManyInput[] = [];
  const lineupSlots: Prisma.TeamLineupSlotCreateManyInput[] = [];
  const availabilities: Prisma.TeamAvailabilityCreateManyInput[] = [];
  const challenges: Prisma.MatchChallengeCreateManyInput[] = [];
  const bookings: Prisma.BookingCreateManyInput[] = [];
  const directBookings: Prisma.DirectBookingCreateManyInput[] = [];
  const tournaments: Prisma.TournamentCreateManyInput[] = [];
  const tournamentEntries: Prisma.TournamentEntryCreateManyInput[] = [];
  const tournamentMatches: Prisma.TournamentMatchCreateManyInput[] = [];
  const matches: Prisma.MatchCreateManyInput[] = [];
  const participants: Prisma.MatchParticipantCreateManyInput[] = [];
  const snapshots: Prisma.MatchLineupSnapshotCreateManyInput[] = [];
  const snapshotPlayers: Prisma.MatchLineupPlayerCreateManyInput[] = [];
  const replies: Prisma.MatchReplyCreateManyInput[] = [];
  const outcomeReports: Prisma.BookingOutcomeReportCreateManyInput[] = [];
  const teamOutcomes: Prisma.BookingTeamOutcomeCreateManyInput[] = [];
  const submissions: Prisma.MatchResultSubmissionCreateManyInput[] = [];
  const consensusWindows: Prisma.MatchConsensusWindowCreateManyInput[] = [];
  const results: Prisma.MatchResultCreateManyInput[] = [];
  const resultDisputes: Prisma.MatchResultDisputeCreateManyInput[] = [];
  const ratingHistories: Prisma.RatingHistoryCreateManyInput[] = [];
  const notifications: Prisma.NotificationCreateManyInput[] = [];

  // ---- Accounts -----------------------------------------------------------------------------

  const avatar = (name: string) =>
    `https://api.dicebear.com/9.x/initials/png?seed=${encodeURIComponent(name)}`;

  const addUser = (data: Omit<Prisma.UserCreateManyInput, "id" | "passwordHash">): string => {
    const id = randomUUID();
    users.push({
      id,
      passwordHash,
      mustChangePassword: false,
      avatarUrl: avatar(data.displayName),
      createdAt: worldCreatedAt,
      ...data,
    });
    return id;
  };

  addUser({
    ...SEED_STAFF.admin,
    roles: ["ADMIN"],
    bio: "FootConnect Admin for Algiers. Provisions Pitch Owners and resolves disputes.",
  });
  const ownerIds = {
    owner: addUser({
      ...SEED_STAFF.owner,
      roles: ["PITCH_OWNER"],
      lat: 36.7441,
      lng: 3.0418,
      bio: "Runs three Pitches across Hydra, the Casbah and El Biar.",
    }),
    owner2: addUser({
      ...SEED_STAFF.owner2,
      roles: ["PITCH_OWNER"],
      lat: 36.7281,
      lng: 3.0839,
      bio: "Owner of Kouba Five Center.",
    }),
    owner3: addUser({
      ...SEED_STAFF.owner3,
      roles: ["PITCH_OWNER"],
      lat: 35.7049,
      lng: -0.6402,
      bio: "Owner of Front de Mer Five in Oran.",
    }),
    owner4: addUser({
      ...SEED_STAFF.owner4,
      roles: ["PITCH_OWNER"],
      lat: 36.4768,
      lng: 2.8339,
      bio: "Owner of Mitidja Five in Blida.",
    }),
  };

  // ---- Teams, Players and saved lineups ------------------------------------------------------

  const formation = SUPPORTED_FORMATIONS[SEED_FORMAT];
  const teamCtx = {} as Record<TeamKey, TeamCtx>;

  for (const def of SEED_TEAMS) {
    const teamId = randomUUID();
    teams.push({
      id: teamId,
      name: def.name,
      city: def.city,
      lat: def.lat,
      lng: def.lng,
      logoUrl: `https://api.dicebear.com/9.x/shapes/png?seed=${encodeURIComponent(def.name)}`,
      status: "ACTIVE",
      createdAt: worldCreatedAt,
    });

    const newPlayers = def.players.map((displayName, i) => {
      const id = addUser({
        email: playerEmail(def.key, i),
        displayName,
        roles: ["PLAYER"],
        skillLevel: def.skillLevel,
        position: playerPosition(i),
        // The Algiers Players have chosen no cities yet, so the app still asks them.
        cities: def.city === "ALGIERS" ? [] : [def.city],
        // Players live within a few hundred metres of their Team's district centre.
        lat: def.lat + ((i % 3) - 1) * 0.002,
        lng: def.lng + (Math.floor(i / 3) - 1) * 0.002,
        bio:
          i === 0
            ? `Captain of ${def.name}. Plays ${formation.positions[i]} out of ${def.district}.`
            : `${formation.positions[i] ?? "Substitute"} for ${def.name}, based in ${def.district}.`,
      });
      return { id, displayName, avatarUrl: avatar(displayName), position: playerPosition(i) };
    });
    const players = [
      ...newPlayers,
      ...(def.borrowed ?? []).map(([team, index]) => teamCtx[team].players[index]!),
    ];
    players.forEach((player, i) =>
      memberships.push({
        teamId,
        userId: player.id,
        role: i === 0 ? "CAPTAIN" : "MEMBER",
        status: "ACTIVE",
        joinedAt: plus(worldCreatedAt, i * HOUR_MS),
      }),
    );

    const lineupId = randomUUID();
    lineups.push({
      id: lineupId,
      teamId,
      format: SEED_FORMAT,
      formationCode: formation.formationCode,
      updatedById: players[0]!.id,
    });
    players.slice(0, formation.playerCount).forEach((player, i) =>
      lineupSlots.push({
        lineupId,
        userId: player.id,
        positionCode: formation.positions[i]!,
        sortOrder: i,
      }),
    );

    teamCtx[def.key] = { id: teamId, def, captainId: players[0]!.id, players };
  }

  // ---- Pitches, Game Options, opening hours, Pitch Blocks -------------------------------------

  const pitchCtx = {} as Record<PitchKey, PitchCtx>;

  for (const def of SEED_PITCHES) {
    const pitchId = randomUUID();
    const ownerId = ownerIds[def.owner];
    pitches.push({
      id: pitchId,
      ownerId,
      name: def.name,
      description: def.description,
      address: def.address,
      city: CITIES[def.city].name,
      lat: def.lat,
      lng: def.lng,
      surface: def.surface,
      currency: "DZD",
      amenities: def.amenities,
      photos: Array.from(
        { length: def.photoCount },
        (_, i) => `https://picsum.photos/seed/footconnect-${def.key}-${i + 1}/1200/800`,
      ),
      bufferMinutes: def.bufferMinutes,
      leadTimeMinutes: def.leadTimeMinutes,
      isActive: true,
      createdAt: worldCreatedAt,
    });

    const optionMap: PitchCtx["options"] = new Map();
    for (const option of def.gameOptions) {
      const id = randomUUID();
      const priceAmountMinor = option.priceDzd * 100;
      gameOptions.push({
        id,
        pitchId,
        format: option.format,
        durationMinutes: option.durationMinutes,
        priceAmountMinor,
        currency: "DZD",
        isActive: option.isActive ?? true,
        createdAt: worldCreatedAt,
      });
      optionMap.set(`${option.format}:${option.durationMinutes}`, { id, priceAmountMinor });
    }

    for (const window of def.hours) {
      for (const dayOfWeek of window.days) {
        availabilityRules.push({
          pitchId,
          dayOfWeek,
          startMinute: window.from * 60,
          endMinute: window.to * 60,
          timezone: "Africa/Algiers",
          isActive: true,
        });
      }
    }

    if (def.block) {
      pitchBlocks.push({
        pitchId,
        startAt: algiersTime(now, def.block.dayOffset, def.block.from),
        endAt: algiersTime(now, def.block.dayOffset, def.block.to),
        reason: def.block.reason,
        createdById: ownerId,
      });
    }

    pitchCtx[def.key] = { id: pitchId, def, ownerId, options: optionMap };
  }

  // ---- Building blocks for the competitive loop -----------------------------------------------

  const verifiedLog: {
    matchId: string;
    home: TeamKey;
    away: TeamKey;
    score: Score;
    verifiedAt: Date;
    homePlayerIds: string[];
    awayPlayerIds: string[];
  }[] = [];
  /** The five who start for a Team, with the fixture's change if there is one. */
  const startersOf = (team: TeamKey, change?: SeedFixture["change"]) => {
    const { players } = teamCtx[team];
    return players
      .slice(0, formation.playerCount)
      .map((player, i) => (change?.team === team && change.out === i ? players[change.in]! : player));
  };
  const outcomeLog = Object.fromEntries(TEAM_KEYS.map((k) => [k, []])) as unknown as Record<
    TeamKey,
    { type: OutcomeType; state: "ACCEPTED" }[]
  >;

  const addAvailability = (p: {
    team: TeamKey;
    startAt: Date;
    status: "OPEN" | "MATCHED" | "EXPIRED";
    createdAt: Date;
    matchedAt?: Date;
    message?: string;
    radiusKm?: number;
  }): string => {
    const id = randomUUID();
    const team = teamCtx[p.team];
    availabilities.push({
      id,
      teamId: team.id,
      createdById: team.captainId,
      startAt: p.startAt,
      endAt: plus(p.startAt, 2 * HOUR_MS),
      format: SEED_FORMAT,
      city: team.def.city,
      originLat: team.def.lat,
      originLng: team.def.lng,
      radiusKm: p.radiusKm ?? 15,
      eloTolerance: 200,
      message: p.message,
      status: p.status,
      expiresAt: p.startAt,
      matchedAt: p.matchedAt,
      createdAt: p.createdAt,
    });
    return id;
  };

  /** A challenge from `home` (challenger, Organizer) to `away`, with both availability windows. */
  const addChallenge = (p: {
    home: TeamKey;
    away: TeamKey;
    startAt: Date;
    endAt: Date;
    createdAt: Date;
    respondedAt?: Date;
    responseDeadline?: Date;
    bookingDeadline?: Date;
    /** It was accepted, but no Booking was confirmed in time. */
    hasExpired?: boolean;
    message?: string;
  }): string => {
    const id = randomUUID();
    const home = teamCtx[p.home];
    const away = teamCtx[p.away];
    const accepted = Boolean(p.respondedAt);
    const availability = (team: TeamKey) =>
      addAvailability({
        team,
        startAt: p.startAt,
        status: p.hasExpired ? "EXPIRED" : accepted ? "MATCHED" : "OPEN",
        matchedAt: p.respondedAt,
        createdAt: plus(p.createdAt, -12 * HOUR_MS),
      });
    challenges.push({
      id,
      challengerTeamId: home.id,
      opponentTeamId: away.id,
      challengerAvailabilityId: availability(p.home),
      opponentAvailabilityId: availability(p.away),
      organizerUserId: home.captainId,
      format: SEED_FORMAT,
      startAt: p.startAt,
      endAt: p.endAt,
      city: home.def.city,
      originLat: cityArea(home.def.city).lat,
      originLng: cityArea(home.def.city).lng,
      radiusKm: CITIES[home.def.city].startingRadiusKm,
      responseDeadline:
        p.responseDeadline ??
        earlier(plus(p.createdAt, 24 * HOUR_MS), plus(p.startAt, -4 * HOUR_MS)),
      bookingDeadline: p.respondedAt
        ? (p.bookingDeadline ??
          earlier(plus(p.respondedAt, 24 * HOUR_MS), plus(p.startAt, -2 * HOUR_MS)))
        : null,
      status: p.hasExpired ? "EXPIRED" : accepted ? "ACCEPTED" : "PENDING",
      message: p.message,
      respondedAt: p.respondedAt,
      createdAt: p.createdAt,
    });
    return id;
  };

  const addBooking = (p: {
    challengeId: string;
    home: TeamKey;
    away: TeamKey;
    pitch: PitchKey;
    durationMinutes: number;
    startAt: Date;
    createdAt: Date;
    confirmedAt?: Date;
    paid?: boolean;
    ownerResponseDeadline?: Date;
    lateCancellationBy?: { team: TeamKey; at: Date; reason: string };
    /** The owner said no, or let the deadline pass. */
    lost?: "DECLINED" | "EXPIRED";
  }): string => {
    const id = randomUUID();
    const pitch = pitchCtx[p.pitch];
    const option = pitch.options.get(`${SEED_FORMAT}:${p.durationMinutes}`);
    if (!option) {
      throw new Error(`${pitch.def.name} has no ${SEED_FORMAT} ${p.durationMinutes} minute Game Option`);
    }
    const cancel = p.lateCancellationBy;
    const ownerResponseDeadline =
      p.ownerResponseDeadline ??
      earlier(plus(p.createdAt, 24 * HOUR_MS), plus(p.startAt, -2 * HOUR_MS));
    bookings.push({
      id,
      pitchId: pitch.id,
      challengeId: p.challengeId,
      organizerUserId: teamCtx[p.home].captainId,
      challengerTeamId: teamCtx[p.home].id,
      opponentTeamId: teamCtx[p.away].id,
      startAt: p.startAt,
      endAt: plus(p.startAt, p.durationMinutes * MINUTE_MS),
      priceAmountMinor: option.priceAmountMinor,
      currency: "DZD",
      gameOptionId: option.id,
      format: SEED_FORMAT,
      durationMinutes: p.durationMinutes,
      status:
        p.lost ??
        (cancel ? "CANCELLED_BY_TEAM" : p.confirmedAt ? "CONFIRMED" : "PENDING_OWNER_CONFIRMATION"),
      paymentStatus: p.paid ? "PAID_AT_VENUE" : "UNPAID",
      ownerResponseDeadline,
      confirmedAt: p.confirmedAt,
      declinedAt: p.lost === "DECLINED" ? plus(p.createdAt, 3 * HOUR_MS) : undefined,
      expiresAt: p.lost === "EXPIRED" ? ownerResponseDeadline : undefined,
      cancelledAt: cancel?.at,
      cancelledByUserId: cancel ? teamCtx[cancel.team].captainId : undefined,
      responsibleTeamId: cancel ? teamCtx[cancel.team].id : undefined,
      cancellationReason: cancel?.reason,
      isLateCancellation: Boolean(cancel),
      createdAt: p.createdAt,
    });
    return id;
  };

  /** The match a confirmed Booking schedules, with both Teams' lineup snapshots. */
  const addMatch = (p: {
    bookingId: string;
    home: TeamKey;
    away: TeamKey;
    pitch: PitchKey;
    startAt: Date;
    endAt: Date;
    status: Prisma.MatchCreateManyInput["status"];
    createdAt: Date;
    change?: SeedFixture["change"];
    /** These Teams' Captains haven't set a Lineup for the match. */
    withoutLineup?: TeamKey[];
    scoreRequestedAt?: Date;
  }): string => {
    const id = randomUUID();
    const sides = [
      { team: teamCtx[p.home], role: "HOME" as const, starters: startersOf(p.home, p.change) },
      { team: teamCtx[p.away], role: "AWAY" as const, starters: startersOf(p.away, p.change) },
    ];
    matches.push({
      id,
      bookingId: p.bookingId,
      homeTeamId: sides[0]!.team.id,
      awayTeamId: sides[1]!.team.id,
      homeCaptainId: sides[0]!.team.captainId,
      awayCaptainId: sides[1]!.team.captainId,
      pitchOwnerId: pitchCtx[p.pitch].ownerId,
      startAt: p.startAt,
      endAt: p.endAt,
      format: SEED_FORMAT,
      status: p.status,
      scoreRequestedAt: p.scoreRequestedAt,
      createdAt: p.createdAt,
    });
    for (const { team, role, starters } of sides) {
      participants.push({
        matchId: id,
        teamId: team.id,
        captainId: team.captainId,
        role,
        createdAt: p.createdAt,
      });
      if (p.withoutLineup?.includes(team.def.key)) continue;
      const snapshotId = randomUUID();
      snapshots.push({
        id: snapshotId,
        matchId: id,
        teamId: team.id,
        formationCode: formation.formationCode,
        submittedById: team.captainId,
        submittedAt: plus(p.createdAt, HOUR_MS),
        version: 1,
        isCurrent: true,
      });
      starters.forEach((player, i) =>
        snapshotPlayers.push({
          snapshotId,
          userId: player.id,
          displayName: player.displayName,
          avatarUrl: player.avatarUrl,
          primaryPosition: player.position,
          positionCode: formation.positions[i]!,
          sortOrder: i,
        }),
      );
    }
    return id;
  };

  /** The owner's outcome report, already accepted by both Captains. */
  const addAcceptedOutcomes = (p: {
    bookingId: string;
    pitch: PitchKey;
    outcomes: [TeamKey, OutcomeType][];
    reportedAt: Date;
    notes?: string;
  }): void => {
    const reportId = randomUUID();
    outcomeReports.push({
      id: reportId,
      bookingId: p.bookingId,
      ownerId: pitchCtx[p.pitch].ownerId,
      reportedAt: p.reportedAt,
      notes: p.notes,
      createdAt: p.reportedAt,
    });
    for (const [team, type] of p.outcomes) {
      teamOutcomes.push({
        reportId,
        bookingId: p.bookingId,
        teamId: teamCtx[team].id,
        type,
        state: "ACCEPTED",
        responseDeadline: plus(p.reportedAt, 24 * HOUR_MS),
        finalizedAt: plus(p.reportedAt, 20 * MINUTE_MS),
        createdAt: p.reportedAt,
      });
      outcomeLog[team].push({ type, state: "ACCEPTED" });
    }
  };

  const addSubmissions = (p: {
    matchId: string;
    home: TeamKey;
    away: TeamKey;
    pitch: PitchKey;
    scores: Partial<Record<SubmitterRole, Score>>;
    firstAt: Date;
  }): void => {
    const submitter: Record<SubmitterRole, string> = {
      HOME_CAPTAIN: teamCtx[p.home].captainId,
      AWAY_CAPTAIN: teamCtx[p.away].captainId,
      PITCH_OWNER: pitchCtx[p.pitch].ownerId,
    };
    (Object.entries(p.scores) as [SubmitterRole, Score][]).forEach(([role, score], i) =>
      submissions.push({
        matchId: p.matchId,
        submitterUserId: submitter[role],
        role,
        homeScore: score[0],
        awayScore: score[1],
        submittedAt: plus(p.firstAt, i * 10 * MINUTE_MS),
      }),
    );
  };

  /** A past, confirmed and paid Booking with its challenge. Everything up to kick-off. */
  const addPastConfirmedBooking = (f: SeedFixture, startAt: Date) => {
    const challengedAt = plus(startAt, -72 * HOUR_MS);
    const acceptedAt = plus(startAt, -66 * HOUR_MS);
    const requestedAt = plus(startAt, -60 * HOUR_MS);
    const confirmedAt = plus(startAt, -54 * HOUR_MS);
    const endAt = plus(startAt, f.durationMinutes * MINUTE_MS);
    const challengeId = addChallenge({
      home: f.home,
      away: f.away,
      startAt,
      endAt,
      createdAt: challengedAt,
      respondedAt: acceptedAt,
    });
    const bookingId = addBooking({
      challengeId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      durationMinutes: f.durationMinutes,
      startAt,
      createdAt: requestedAt,
      confirmedAt,
      paid: true,
    });
    return { bookingId, endAt, confirmedAt };
  };

  const fixtureStart = (f: SeedFixture) => algiersTime(now, -f.daysAgo, f.hour);

  /** Elo is applied later, in date order. */
  const addVerifiedResult = (p: {
    matchId: string;
    home: TeamKey;
    away: TeamKey;
    score: Score;
    method: Prisma.MatchResultCreateManyInput["verificationMethod"];
    verifiedAt: Date;
    change?: SeedFixture["change"];
  }): void => {
    const { matchId, home, away, score, verifiedAt } = p;
    results.push({
      matchId,
      homeScore: score[0],
      awayScore: score[1],
      verificationMethod: p.method,
      verifiedAt,
      ratingAppliedAt: verifiedAt,
      createdAt: verifiedAt,
    });
    const starterIds = (team: TeamKey) => startersOf(team, p.change).map((player) => player.id);
    verifiedLog.push({
      matchId,
      home,
      away,
      score,
      verifiedAt,
      homePlayerIds: starterIds(home),
      awayPlayerIds: starterIds(away),
    });
  };

  /** A played match that all three parties agreed on. */
  const addVerifiedMatch = (f: SeedFixture): void => {
    const startAt = fixtureStart(f);
    const { bookingId, endAt, confirmedAt } = addPastConfirmedBooking(f, startAt);
    const matchId = addMatch({
      bookingId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      startAt,
      endAt,
      status: "VERIFIED",
      createdAt: confirmedAt,
      change: f.change,
    });
    addAcceptedOutcomes({
      bookingId,
      pitch: f.pitch,
      outcomes: [
        [f.home, "COMPLETED"],
        [f.away, "COMPLETED"],
      ],
      reportedAt: plus(endAt, 15 * MINUTE_MS),
    });
    const score: Score = [f.homeScore, f.awayScore];
    addSubmissions({
      matchId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      scores: { HOME_CAPTAIN: score, AWAY_CAPTAIN: score, PITCH_OWNER: score },
      firstAt: plus(endAt, 40 * MINUTE_MS),
    });
    addVerifiedResult({ ...f, matchId, score, method: "UNANIMOUS", verifiedAt: plus(endAt, 60 * MINUTE_MS) });
  };

  // ---- History --------------------------------------------------------------------------------

  [...CORE_FIXTURES, ...BACKGROUND_FIXTURES, ...CITY_FIXTURES].forEach(addVerifiedMatch);

  {
    // No-show: the away Team never turns up. The home Team keeps a clean record.
    const f = NO_SHOW_FIXTURE;
    const startAt = fixtureStart(f);
    const { bookingId, endAt, confirmedAt } = addPastConfirmedBooking(f, startAt);
    addMatch({
      bookingId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      startAt,
      endAt,
      status: "NO_SHOW",
      createdAt: confirmedAt,
    });
    addAcceptedOutcomes({
      bookingId,
      pitch: f.pitch,
      outcomes: [
        [f.home, "COMPLETED"],
        [f.away, "NO_SHOW"],
      ],
      reportedAt: plus(endAt, 15 * MINUTE_MS),
      notes: `${teamCtx[f.away].def.name} did not turn up. ${teamCtx[f.home].def.name} was on the Pitch on time.`,
    });
  }

  {
    // Late cancellation: the away Captain cancels three hours before kick-off.
    const f = LATE_CANCELLATION_FIXTURE;
    const startAt = fixtureStart(f);
    const cancelledAt = plus(startAt, -3 * HOUR_MS);
    const endAt = plus(startAt, f.durationMinutes * MINUTE_MS);
    const challengeId = addChallenge({
      home: f.home,
      away: f.away,
      startAt,
      endAt,
      createdAt: plus(startAt, -72 * HOUR_MS),
      respondedAt: plus(startAt, -66 * HOUR_MS),
    });
    const confirmedAt = plus(startAt, -54 * HOUR_MS);
    const bookingId = addBooking({
      challengeId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      durationMinutes: f.durationMinutes,
      startAt,
      createdAt: plus(startAt, -60 * HOUR_MS),
      confirmedAt,
      lateCancellationBy: { team: f.away, at: cancelledAt, reason: "Not enough Players available" },
    });
    addMatch({
      bookingId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      startAt,
      endAt,
      status: "CANCELLED",
      createdAt: confirmedAt,
    });
    addAcceptedOutcomes({
      bookingId,
      pitch: f.pitch,
      outcomes: [
        [f.home, "COMPLETED"],
        [f.away, "LATE_CANCELLATION"],
      ],
      reportedAt: plus(cancelledAt, HOUR_MS),
      notes: `${teamCtx[f.away].def.name} cancelled three hours before kick-off.`,
    });
  }

  for (const { daysAgo, hour, home, away, pitch, answer } of LOST_REQUESTS) {
    const startAt = algiersTime(now, -daysAgo, hour);
    const challengeId = addChallenge({
      home,
      away,
      startAt,
      endAt: plus(startAt, HOUR_MS),
      createdAt: plus(startAt, -72 * HOUR_MS),
      respondedAt: plus(startAt, -66 * HOUR_MS),
      hasExpired: true,
    });
    addBooking({
      challengeId,
      home,
      away,
      pitch,
      durationMinutes: 60,
      startAt,
      createdAt: plus(startAt, -60 * HOUR_MS),
      lost: answer,
    });
  }

  // ---- In-flight states -----------------------------------------------------------------------
  // One live example of each stage of the loop, on the core owner's Pitches where a Pitch is
  // involved. Deadlines are pushed out so they do not lapse during a day of testing.

  const farDeadline = plus(now, (SEED_MIN_DEADLINE_HOURS + 24) * HOUR_MS);

  const notify = async (
    eventType: string,
    eventKey: string,
    payload: Record<string, unknown>,
    createdAt: Date,
    readBy: string[] = [],
  ): Promise<void> => {
    for (const n of await resolveEventNotifications(eventType, payload, eventKey)) {
      notifications.push({
        ...n,
        createdAt,
        readAt: readBy.includes(n.recipientUserId) ? plus(createdAt, 30 * MINUTE_MS) : null,
      });
    }
  };

  const captainsPayload = (home: TeamKey, away: TeamKey) => ({
    challengerTeamId: teamCtx[home].id,
    challengerCaptainId: teamCtx[home].captainId,
    challengerTeamName: teamCtx[home].def.name,
    opponentTeamId: teamCtx[away].id,
    opponentCaptainId: teamCtx[away].captainId,
    opponentTeamName: teamCtx[away].def.name,
    organizerUserId: teamCtx[home].captainId,
    homeCaptainId: teamCtx[home].captainId,
    awayCaptainId: teamCtx[away].captainId,
  });

  // 1. Open availability with no challenge yet. Team A's Captain gets recommendations from the
  //    other open windows that evening; Team B's Captain has one to browse two days later.
  const openEvening = algiersTime(now, 6, 19);
  addAvailability({
    team: "a",
    startAt: openEvening,
    status: "OPEN",
    createdAt: plus(now, -3 * HOUR_MS),
    message: "Looking for a competitive 5-a-side next week. Hydra or nearby.",
  });
  addAvailability({
    team: "h",
    startAt: openEvening,
    status: "OPEN",
    createdAt: plus(now, -5 * HOUR_MS),
    message: "New Team looking for a first match.",
  });
  addAvailability({
    team: "i",
    startAt: openEvening,
    status: "OPEN",
    createdAt: plus(now, -4 * HOUR_MS),
    message: "New Team, experienced Players. Give us a proper match.",
  });
  addAvailability({
    team: "d",
    startAt: algiersTime(now, 6, 18),
    status: "OPEN",
    createdAt: plus(now, -8 * HOUR_MS),
  });
  addAvailability({
    team: "g",
    startAt: algiersTime(now, 8, 19),
    status: "OPEN",
    createdAt: plus(now, -6 * HOUR_MS),
  });

  // The same evening in Oran and Blida, so a search there finds both of the city's Teams.
  for (const team of CITY_TEAM_KEYS) {
    addAvailability({
      team,
      startAt: openEvening,
      status: "OPEN",
      createdAt: plus(now, -7 * HOUR_MS),
      radiusKm: CITIES[teamCtx[team].def.city].startingRadiusKm,
    });
  }

  // 2. A challenge awaiting the opponent Captain's answer: Team C challenges Team B.
  {
    const startAt = algiersTime(now, 5, 19);
    const createdAt = plus(now, -2 * HOUR_MS);
    const challengeId = addChallenge({
      home: "c",
      away: "b",
      startAt,
      endAt: plus(startAt, HOUR_MS),
      createdAt,
      responseDeadline: farDeadline,
      message: "Fancy a match this week? We can travel to the Casbah.",
    });
    await notify(
      "challenge.received",
      `challenge:received:${challengeId}`,
      { challengeId, ...captainsPayload("c", "b") },
      createdAt,
    );
  }

  // 3. An accepted challenge awaiting the Organizer's Booking: Team A challenged Team E.
  {
    const startAt = algiersTime(now, 4, 19);
    const respondedAt = plus(now, -HOUR_MS);
    const challengeId = addChallenge({
      home: "a",
      away: "e",
      startAt,
      endAt: plus(startAt, HOUR_MS),
      createdAt: plus(now, -6 * HOUR_MS),
      respondedAt,
      bookingDeadline: farDeadline,
      message: "Rematch from last season?",
    });
    await notify(
      "challenge.accepted",
      `challenge:accepted:${challengeId}`,
      { challengeId, ...captainsPayload("a", "e") },
      respondedAt,
    );
  }

  // 4. A Booking awaiting the owner's confirmation: Team B (Organizer) v Team F at Hydra Arena.
  {
    const startAt = algiersTime(now, 7, 20);
    const respondedAt = plus(now, -5 * HOUR_MS);
    const requestedAt = plus(now, -90 * MINUTE_MS);
    const challengeId = addChallenge({
      home: "b",
      away: "f",
      startAt,
      endAt: plus(startAt, HOUR_MS),
      createdAt: plus(now, -10 * HOUR_MS),
      respondedAt,
      bookingDeadline: farDeadline,
    });
    const bookingId = addBooking({
      challengeId,
      home: "b",
      away: "f",
      pitch: "hydra",
      durationMinutes: 60,
      startAt,
      createdAt: requestedAt,
      ownerResponseDeadline: farDeadline,
    });
    await notify(
      "challenge.accepted",
      `challenge:accepted:${challengeId}`,
      { challengeId, ...captainsPayload("b", "f") },
      respondedAt,
      [teamCtx.b.captainId],
    );
    await notify(
      "booking.requested",
      `booking:requested:${bookingId}`,
      {
        bookingId,
        pitchId: pitchCtx.hydra.id,
        pitchOwnerId: pitchCtx.hydra.ownerId,
        pitchName: pitchCtx.hydra.def.name,
        ...captainsPayload("b", "f"),
      },
      requestedAt,
    );
  }

  /** A confirmed Booking with its scheduled match, kick-off still ahead (or just passed). */
  const addConfirmedUpcoming = async (
    home: TeamKey,
    away: TeamKey,
    pitch: PitchKey,
    startAt: Date,
    readBy: string[] = [],
    withoutLineup?: TeamKey[],
  ) => {
    const endAt = plus(startAt, HOUR_MS);
    const confirmedAt = plus(now, -26 * HOUR_MS);
    const challengeId = addChallenge({
      home,
      away,
      startAt,
      endAt,
      createdAt: plus(now, -40 * HOUR_MS),
      respondedAt: plus(now, -34 * HOUR_MS),
    });
    const bookingId = addBooking({
      challengeId,
      home,
      away,
      pitch,
      durationMinutes: 60,
      startAt,
      createdAt: plus(now, -30 * HOUR_MS),
      confirmedAt,
    });
    const matchId = addMatch({
      bookingId,
      home,
      away,
      pitch,
      startAt,
      endAt,
      status: "SCHEDULED",
      createdAt: confirmedAt,
      withoutLineup,
    });
    await notify(
      "booking.confirmed",
      `booking:confirmed:${bookingId}`,
      { bookingId, pitchId: pitchCtx[pitch].id, pitchName: pitchCtx[pitch].def.name, ...captainsPayload(home, away) },
      confirmedAt,
      readBy,
    );
    return matchId;
  };

  /** Replies by a Player's place in the Team, the Captain first. Anyone not listed hasn't answered. */
  const addReplies = (
    matchId: string,
    team: TeamKey,
    answers: Record<number, "IN" | "OUT">,
    setByCaptain: number[] = [],
  ) => {
    const { id: teamId, players, captainId } = teamCtx[team];
    for (const [index, answer] of Object.entries(answers)) {
      const userId = players[Number(index)]!.id;
      const setById = setByCaptain.includes(Number(index)) ? captainId : userId;
      replies.push({ matchId, teamId, userId, answer, setById });
    }
  };

  // 5. A confirmed match scheduled for tomorrow: the core derby, indoors. Atlas Hydra FC hasn't set
  //    its Lineup, and the ST of its saved one is Out.
  const derbyId = await addConfirmedUpcoming(
    "a",
    "b",
    "casbah",
    algiersTime(now, 1, 19),
    [teamCtx.a.captainId],
    ["a"],
  );
  addReplies(derbyId, "a", { 0: "IN", 1: "IN", 4: "OUT" });
  addReplies(derbyId, "b", { 0: "IN", 1: "IN", 2: "IN", 5: "OUT" }, [2]);
  //    Plus one tonight between background Teams, so the owner's Today view is never empty.
  const tonightId = await addConfirmedUpcoming("c", "d", "casbah", algiersTime(now, 0, 21), [
    teamCtx.c.captainId,
    teamCtx.d.captainId,
  ]);
  addReplies(tonightId, "c", { 0: "IN", 1: "IN", 2: "IN", 3: "IN" });
  addReplies(tonightId, "d", { 0: "IN", 1: "OUT", 2: "IN" });

  // 6. A played match awaiting score submissions: Team A v Team G at Hydra Arena. It ended within
  //    the last two hours when the Pitch was open, otherwise last night. The owner has reported
  //    the outcome and entered a score; both Captains still owe theirs.
  {
    const local = plus(now, ALGIERS_UTC_OFFSET_HOURS * HOUR_MS);
    const recentHour = local.getUTCHours() - 2;
    const startAt =
      recentHour >= 9 && recentHour <= 20
        ? algiersTime(now, 0, recentHour)
        : algiersTime(now, -1, 21);
    const endAt = plus(startAt, HOUR_MS);
    const f: SeedFixture = {
      daysAgo: 0,
      hour: 0,
      home: "a",
      away: "g",
      homeScore: 2,
      awayScore: 1,
      pitch: "hydra",
      durationMinutes: 60,
    };
    const { bookingId, confirmedAt } = addPastConfirmedBooking(f, startAt);
    const matchId = addMatch({
      bookingId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      startAt,
      endAt,
      status: "AWAITING_RESULTS",
      createdAt: confirmedAt,
    });
    addAcceptedOutcomes({
      bookingId,
      pitch: f.pitch,
      outcomes: [
        [f.home, "COMPLETED"],
        [f.away, "COMPLETED"],
      ],
      reportedAt: plus(endAt, 5 * MINUTE_MS),
    });
    addSubmissions({
      matchId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      scores: { PITCH_OWNER: [f.homeScore, f.awayScore] },
      firstAt: plus(endAt, 10 * MINUTE_MS),
    });
    await notify(
      "score.requested",
      `score:requested:${matchId}`,
      { matchId, pitchOwnerId: pitchCtx.hydra.ownerId, ...captainsPayload(f.home, f.away) },
      plus(endAt, 10 * MINUTE_MS),
    );
  }

  // 7. A match with three different scores, in dispute for the Admin: Team B v Team C.
  {
    const startAt = algiersTime(now, -3, 20);
    const endAt = plus(startAt, HOUR_MS);
    const f: SeedFixture = {
      daysAgo: 3,
      hour: 20,
      home: "b",
      away: "c",
      homeScore: 0,
      awayScore: 0,
      pitch: "hydra",
      durationMinutes: 60,
    };
    const { bookingId, confirmedAt } = addPastConfirmedBooking(f, startAt);
    const matchId = addMatch({
      bookingId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      startAt,
      endAt,
      status: "DISPUTED",
      createdAt: confirmedAt,
    });
    addAcceptedOutcomes({
      bookingId,
      pitch: f.pitch,
      outcomes: [
        [f.home, "COMPLETED"],
        [f.away, "COMPLETED"],
      ],
      reportedAt: plus(endAt, 15 * MINUTE_MS),
    });
    addSubmissions({
      matchId,
      home: f.home,
      away: f.away,
      pitch: f.pitch,
      scores: { HOME_CAPTAIN: [3, 2], AWAY_CAPTAIN: [2, 3], PITCH_OWNER: [2, 2] },
      firstAt: plus(endAt, 30 * MINUTE_MS),
    });
    const disputedAt = plus(endAt, 50 * MINUTE_MS);
    // Opened by the system, exactly as three different submissions do in the matches service.
    resultDisputes.push({
      matchId,
      openedById: null,
      reason: "ALL_DIFFERENT",
      status: "OPEN",
      createdAt: disputedAt,
    });
    await notify(
      "result.disputed",
      `result:disputed:${matchId}`,
      { matchId, reason: "ALL_DIFFERENT", pitchOwnerId: pitchCtx.hydra.ownerId, ...captainsPayload(f.home, f.away) },
      disputedAt,
    );
  }

  // ---- Tournaments: the Pitch Owner's three, and those that Players host or want to ------------

  // The worker sends these once it starts: who they are for depends on the Teams written below.
  const tournamentEvents: Prisma.NotificationOutboxCreateManyInput[] = [];
  const askedFor = ({ team, between, weekdays, message }: Omit<SeedProposal, "name" | "pitch">, pitchId: string) => ({
    hostId: teamCtx[team].captainId,
    hostTeamId: teamCtx[team].id,
    proposedPitchId: pitchId,
    firstDay: new Date(addDays(dayOf(now), between[0])),
    lastDay: new Date(addDays(dayOf(now), between[1])),
    weekdays,
    message,
  });
  for (const t of SEED_TOURNAMENTS) {
    const id = randomUUID();
    const { id: pitchId, def: pitch, ownerId } = pitchCtx[t.pitch];
    const closesAt = algiersTime(now, t.closesOn, 20);
    const publishedAt = algiersTime(now, t.closesOn - 14, 12);
    const drawnAt = t.groups ? plus(closesAt, HOUR_MS) : null;
    tournaments.push({
      id,
      hostId: ownerId,
      ...(t.byPlayer && { ...askedFor(t.byPlayer, pitchId), priceAmountMinor: t.byPlayer.priceDzd * 100 }),
      pitchOwnerId: ownerId,
      city: pitch.city,
      name: t.name,
      format: SEED_FORMAT,
      durationMinutes: 60,
      places: 8,
      entryFeeAmountMinor: t.entryFeeDzd * 100,
      prize: t.prize,
      note: t.note,
      closesAt,
      status: drawnAt ? "DRAWN" : "OPEN",
      drawnAt,
      drawSeed: drawnAt && t.name,
      createdAt: publishedAt,
    });

    const placeOf = (team: TeamKey) => {
      const [group, teams] = Object.entries(t.groups ?? {}).find(([, inGroup]) => inGroup.includes(team)) ?? [];
      return { group, place: teams && teams.indexOf(team) + 1 };
    };
    const accepted = Object.keys(t.accepted) as TeamKey[];
    [...accepted, ...(t.asked ?? [])].forEach((team, i) => {
      const askedAt = plus(publishedAt, (i + 1) * 30 * MINUTE_MS);
      tournamentEntries.push({
        tournamentId: id,
        teamId: teamCtx[team].id,
        state: accepted.includes(team) ? "ACCEPTED" : "ASKED",
        paymentStatus: t.accepted[team],
        askedAt,
        acceptedAt: accepted.includes(team) ? plus(askedAt, HOUR_MS) : null,
        ...placeOf(team),
        createdAt: askedAt,
      });
    });

    const played = playSeedTournament(t, { id: pitchId, bufferMinutes: pitch.bufferMinutes }, now);
    if (!drawnAt) {
      const payload = { tournamentId: id } satisfies TournamentOpenedPayload;
      tournamentEvents.push({ eventType: "tournament.opened", eventKey: `tournament:opened:${id}`, payload });
    } else if (played.some((match) => match.startAt > now)) {
      const teams = Object.entries(t.groups!).flatMap(([group, inGroup]) =>
        inGroup.map((team) => ({
          teamId: teamCtx[team].id,
          stageName: tournamentStageName({ stage: "GROUP", group }),
          matches: played
            .filter((match) => match.stage === "GROUP" && (match.home === team || match.away === team))
            .map(({ home, away, startAt }) => ({
              opponentTeamName: teamCtx[(home === team ? away : home)!].def.name,
              startAt: startAt.toISOString(),
            })),
        })),
      );
      const payload = { tournamentId: id, tournamentName: t.name, teams } satisfies TournamentDrawnPayload;
      tournamentEvents.push({ eventType: "tournament.drawn", eventKey: `tournament:drawn:${id}`, payload });
    }

    for (const match of played) {
      const { home, away, homeSource, awaySource, startAt, endAt, ...rest } = match;
      const tournamentMatchId = randomUUID();
      tournamentMatches.push({
        ...rest,
        id: tournamentMatchId,
        tournamentId: id,
        startAt,
        endAt,
        home: homeSource,
        away: awaySource,
        homeTeamId: home && teamCtx[home].id,
        awayTeamId: away && teamCtx[away].id,
      });
      if (!home || !away) continue;

      // Its Teams have been known since the draw, or since the evening before.
      const createdAt = match.stage === "GROUP" ? drawnAt! : plus(startAt, -20 * HOUR_MS);
      const bookingId = randomUUID();
      bookings.push({
        id: bookingId,
        tournamentMatchId,
        pitchId,
        organizerUserId: ownerId,
        challengerTeamId: teamCtx[home].id,
        opponentTeamId: teamCtx[away].id,
        startAt,
        endAt,
        priceAmountMinor: 0,
        paymentStatus: "WAIVED",
        format: SEED_FORMAT,
        durationMinutes: 60,
        status: "CONFIRMED",
        ownerResponseDeadline: createdAt,
        confirmedAt: createdAt,
        createdAt,
      });
      const teams = { bookingId, home, away, pitch: t.pitch, startAt, endAt, createdAt };
      if (startAt > now) {
        addMatch({ ...teams, status: "SCHEDULED", withoutLineup: [home, away] });
        continue;
      }
      if (match.homeScore === null || match.awayScore === null) {
        // The owner forgot the score, so both Captains are asked for it.
        const matchId = addMatch({ ...teams, status: "AWAITING_RESULTS", scoreRequestedAt: now });
        const people = { matchId, pitchOwnerId: ownerId, ...captainsPayload(home, away) };
        await notify("score.requested", `score:requested:${matchId}`, people, now);
        continue;
      }

      const reportedAt = plus(endAt, 15 * MINUTE_MS);
      const came = (score: number): OutcomeType => (match.walkover && score === 0 ? "NO_SHOW" : "COMPLETED");
      const outcomes: [TeamKey, OutcomeType][] = [
        [home, came(match.homeScore)],
        [away, came(match.awayScore)],
      ];
      addAcceptedOutcomes({ bookingId, pitch: t.pitch, outcomes, reportedAt });
      if (match.walkover) {
        addMatch({ ...teams, status: "NO_SHOW" });
        continue;
      }
      const score: Score = [match.homeScore, match.awayScore];
      // Yesterday's can still be disputed.
      const isVerified = plus(endAt, 48 * HOUR_MS) <= now;
      const matchId = addMatch({ ...teams, status: isVerified ? "VERIFIED" : "CONSENSUS_PENDING" });
      addSubmissions({ matchId, home, away, pitch: t.pitch, scores: { PITCH_OWNER: score }, firstAt: reportedAt });
      const closes = isVerified ? plus(reportedAt, 24 * HOUR_MS) : farDeadline;
      consensusWindows.push({
        matchId,
        proposedHomeScore: score[0],
        proposedAwayScore: score[1],
        opensAt: reportedAt,
        closesAt: closes,
        status: isVerified ? "VERIFIED" : "OPEN",
        createdAt: reportedAt,
      });
      if (isVerified) {
        addVerifiedResult({ matchId, home, away, score, method: "PITCH_OWNER", verifiedAt: closes });
        continue;
      }
      const entered = {
        matchId,
        homeTeamName: teamCtx[home].def.name,
        awayTeamName: teamCtx[away].def.name,
        homeScore: score[0],
        awayScore: score[1],
        recipientUserIds: [teamCtx[home].captainId, teamCtx[away].captainId],
        disputeBy: closes.toISOString(),
      };
      await notify("score.entered", `score:entered:${matchId}`, entered, reportedAt);
    }
  }

  for (const { name, pitch: pitchKey, offer, ...request } of SEED_PROPOSALS) {
    const id = randomUUID();
    const { id: pitchId, def: pitch, ownerId } = pitchCtx[pitchKey];
    const { captainId, def: team } = teamCtx[request.team];
    const respondBy = plus(now, SEED_MIN_DEADLINE_HOURS * HOUR_MS);
    const deadline = respondBy.toISOString();
    tournaments.push({
      id,
      ...askedFor(request, pitchId),
      pitchOwnerId: ownerId,
      city: pitch.city,
      name,
      format: SEED_FORMAT,
      places: 8,
      status: offer ? "OFFERED" : "PROPOSED",
      respondBy,
      durationMinutes: offer && 60,
      priceAmountMinor: offer && offer.priceDzd * 100,
      createdAt: plus(now, -24 * HOUR_MS),
    });
    if (offer) {
      for (const match of playSeedTournament({ name, ...offer }, { id: pitchId, bufferMinutes: pitch.bufferMinutes }, now)) {
        const { number, stage, group, homeSource, awaySource, startAt, endAt } = match;
        tournamentMatches.push({ tournamentId: id, number, stage, group, home: homeSource, away: awaySource, pitchId, startAt, endAt });
      }
    }
    const event: PlayerTournamentEvent = offer
      ? { eventType: "tournament.offered", price: { amountMinor: offer.priceDzd * 100, currency: "DZD" }, deadline }
      : { eventType: "tournament.proposed", teamName: team.name, pitchName: pitch.name, places: 8, deadline };
    const payload = { tournamentId: id, tournamentName: name, recipientUserId: offer ? captainId : ownerId, ...event } satisfies PlayerTournamentPayload;
    tournamentEvents.push({ eventType: event.eventType, eventKey: proposalKey(event.eventType, id, now), payload });
  }

  // ---- Direct Bookings, around the Bookings above -----------------------------------------------

  const weekdayOf = (daysAgo: number) =>
    plus(algiersTime(now, -daysAgo, 0), ALGIERS_UTC_OFFSET_HOURS * HOUR_MS).getUTCDay();
  for (const { pitch, daysAgo, hour, durationMinutes, ...rest } of directBookingHistory(weekdayOf)) {
    const { id: pitchId, def, options } = pitchCtx[pitch];
    const option = options.get(`${rest.format}:${durationMinutes}`)!;
    const startAt = algiersTime(now, -daysAgo, Math.floor(hour), (hour % 1) * 60);
    const endAt = plus(startAt, durationMinutes * MINUTE_MS);
    const buffer = def.bufferMinutes * MINUTE_MS;
    const isTaken = bookings.some(
      (b) =>
        b.pitchId === pitchId &&
        b.status === "CONFIRMED" &&
        plus(b.startAt as Date, -buffer) < endAt &&
        plus(b.endAt as Date, buffer) > startAt,
    );
    if (isTaken) continue;
    directBookings.push({
      ...rest,
      pitchId,
      startAt,
      endAt,
      gameOptionId: option.id,
      priceAmountMinor: option.priceAmountMinor,
      createdAt: plus(startAt, -48 * HOUR_MS),
    });
  }

  // ---- Elo and reliability, from the real domain functions -------------------------------------

  const record = Object.fromEntries(
    TEAM_KEYS.map((k) => [k, { rating: null, division: null, wins: 0, draws: 0, losses: 0 }]),
  ) as unknown as Record<
    TeamKey,
    {
      /** Null until the Team's first Verified Result. */
      rating: number | null;
      division: DivisionLevel | null;
      wins: number;
      draws: number;
      losses: number;
    }
  >;
  const ledger = new PlayerRatingLedger();

  verifiedLog.sort((x, y) => x.verifiedAt.getTime() - y.verifiedAt.getTime());
  for (const m of verifiedLog) {
    const home = record[m.home];
    const away = record[m.away];
    const rated = ledger.rate(
      {
        matchId: m.matchId,
        homeTeamId: teamCtx[m.home].id,
        awayTeamId: teamCtx[m.away].id,
        homeScore: m.score[0],
        awayScore: m.score[1],
        homePlayerIds: m.homePlayerIds,
        awayPlayerIds: m.awayPlayerIds,
      },
      { homeTeamElo: home.rating, awayTeamElo: away.rating, appliedAt: m.verifiedAt },
    );
    const elo = calculateEloDelta(rated.homeTeamElo, rated.awayTeamElo, m.score[0], m.score[1]);
    for (const [team, opponent, side] of [
      [m.home, m.away, elo.home],
      [m.away, m.home, elo.away],
    ] as const) {
      ratingHistories.push({
        teamId: teamCtx[team].id,
        opponentTeamId: teamCtx[opponent].id,
        matchId: m.matchId,
        ratingBefore: side.before,
        expectedScore: new Prisma.Decimal(side.expected.toFixed(4)),
        actualScore: new Prisma.Decimal(side.actual.toFixed(4)),
        ratingChange: side.delta,
        ratingAfter: side.after,
        createdAt: m.verifiedAt,
      });
      record[team].rating = side.after;
      record[team].division = nextDivision(record[team].division, side.after);
      if (side.actual === 1) record[team].wins += 1;
      else if (side.actual === 0.5) record[team].draws += 1;
      else record[team].losses += 1;
    }
  }

  const teamRatings: Prisma.TeamRatingCreateManyInput[] = TEAM_KEYS.map((k) => ({
    teamId: teamCtx[k].id,
    rating: record[k].rating ?? STARTING_RATING,
    division: record[k].division,
    matchesPlayed: record[k].wins + record[k].draws + record[k].losses,
    wins: record[k].wins,
    draws: record[k].draws,
    losses: record[k].losses,
    createdAt: worldCreatedAt,
  }));

  const playerRatings = ledger.ratings.map((rating) => ({ ...rating, createdAt: worldCreatedAt }));

  const teamReliabilities: Prisma.TeamReliabilityCreateManyInput[] = TEAM_KEYS.map((k) => {
    const calc = calculateReliability(outcomeLog[k]);
    return {
      teamId: teamCtx[k].id,
      completed: calc.completed,
      lateCancellations: calc.lateCancellations,
      noShows: calc.noShows,
      resolvedCount: calc.resolvedCount,
      earnedQuarterPoints: calc.earnedQuarterPoints,
      percentage: calc.percentage,
    };
  });

  // ---- Write: empty every table, then insert in foreign-key order, all in one transaction ------

  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
  const truncate = `TRUNCATE TABLE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`;

  await db.$transaction([
    db.$executeRawUnsafe(truncate),
    db.user.createMany({ data: users }),
    db.pitch.createMany({ data: pitches }),
    db.gameOption.createMany({ data: gameOptions }),
    db.pitchAvailabilityRule.createMany({ data: availabilityRules }),
    db.pitchBlock.createMany({ data: pitchBlocks }),
    db.team.createMany({ data: teams }),
    db.teamRating.createMany({ data: teamRatings }),
    db.playerRating.createMany({ data: playerRatings }),
    db.teamReliability.createMany({ data: teamReliabilities }),
    db.teamMembership.createMany({ data: memberships }),
    db.teamLineup.createMany({ data: lineups }),
    db.teamLineupSlot.createMany({ data: lineupSlots }),
    db.teamAvailability.createMany({ data: availabilities }),
    db.matchChallenge.createMany({ data: challenges }),
    db.tournament.createMany({ data: tournaments }),
    db.tournamentEntry.createMany({ data: tournamentEntries }),
    db.tournamentMatch.createMany({ data: tournamentMatches }),
    db.booking.createMany({ data: bookings }),
    db.directBooking.createMany({ data: directBookings }),
    db.match.createMany({ data: matches }),
    db.matchParticipant.createMany({ data: participants }),
    db.matchLineupSnapshot.createMany({ data: snapshots }),
    db.matchLineupPlayer.createMany({ data: snapshotPlayers }),
    db.matchReply.createMany({ data: replies }),
    db.bookingOutcomeReport.createMany({ data: outcomeReports }),
    db.bookingTeamOutcome.createMany({ data: teamOutcomes }),
    db.matchResultSubmission.createMany({ data: submissions }),
    db.matchConsensusWindow.createMany({ data: consensusWindows }),
    db.matchResult.createMany({ data: results }),
    db.matchResultDispute.createMany({ data: resultDisputes }),
    db.ratingHistory.createMany({ data: ratingHistories }),
    db.playerRatingHistory.createMany({ data: ledger.histories }),
    db.notification.createMany({ data: notifications }),
    db.notificationOutbox.createMany({ data: tournamentEvents }),
  ]);

  return {
    users: users.length,
    teams: teams.length,
    pitches: pitches.length,
    gameOptions: gameOptions.length,
    bookings: bookings.length,
    directBookings: directBookings.length,
    matches: matches.length,
    verifiedMatches: verifiedLog.length,
    tournaments: tournaments.length,
    ratingHistories: ratingHistories.length,
    playerRatingHistories: ledger.histories.length,
    notifications: notifications.length,
  };
}
