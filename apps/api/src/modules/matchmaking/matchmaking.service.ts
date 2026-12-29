import { z } from "zod";
import type {
  MatchChallenge as MatchChallengeRecord,
  TeamAvailability as TeamAvailabilityRecord,
} from "@prisma/client";
import {
  AVAILABILITY_MAX_DURATION_MINUTES,
  AVAILABILITY_MIN_DURATION_MINUTES,
  AVAILABILITY_MIN_LEAD_TIME_HOURS,
  buildCreateTeamAvailabilitySchema,
  buildUpdateTeamAvailabilitySchema,
  calculateChallengeBookingDeadline,
  calculateChallengeResponseDeadline,
  CITIES,
  cityArea,
  citySchema,
  createMatchChallengeSchema,
  matchChallengeDetailSchema,
  matchChallengeResponseSchema,
  matchChallengeSummarySchema,
  searchCentre,
  STARTING_ELO,
  type ChallengeAction,
  type City,
  type Coordinates,
  type CreateMatchChallengeInput,
  type CreateTeamAvailabilityInput,
  type MatchChallengeDetail,
  type MatchChallengeResponse,
  type MatchChallengeSummary,
  type MatchChallengesQuery,
  type OpponentRecommendation,
  type PaginatedMatchChallenges,
  type PaginatedRecommendations,
  type PaginationQuery,
  type PublicTeamAvailability,
  type RecommendedTeamSummary,
  type TeamAvailability,
  type UpdateTeamAvailabilityInput,
} from "@footconnect/shared";
import {
  hashIdempotencyRequest,
  readIdempotentResult,
  storeIdempotentResult,
} from "../../lib/idempotency";
import { logLifecycleTransition, metrics } from "../../lib/observability";
import { tryEnqueueLifecycleJob } from "../../lib/queue";
import {
  isReminderDue,
  pendingReminders,
  REMINDER_HOURS,
  reminderTime,
  type DueAction,
} from "../../lib/reminders";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { HttpError } from "../../middleware/error-handler";
import { assertCitiesOpen } from "../cities/cities.service";
import * as ratingsService from "../ratings/ratings.service";
import * as teamsService from "../teams/teams.service";
import * as bookingsService from "../bookings/bookings.service";
import * as notificationsService from "../notifications/notifications.service";
import * as usersService from "../users/users.service";
import {
  assertCanCancelAvailability,
  assertNoOpenOverlap,
} from "./availability-rules";
import * as repo from "./matchmaking.repository";
import {
  checkRecommendationEligibility,
  closeness,
  scoreRecommendation,
} from "./recommendation-score";

// Public surface of the matchmaking module.

/**
 * A window's city: its own, or its Team's home city when an app that only sends an origin
 * published it. Its origin may be a Captain's saved location, so no response is made from it.
 */
async function cityOf(window: Pick<TeamAvailabilityRecord, "city" | "teamId">): Promise<City> {
  return window.city ?? (await teamsService.getTeam(window.teamId)).city;
}

/** Where a Captain's search in a city starts: their saved location if they're in it, else its centre. */
async function searchCentreFor(captainId: string, city: City): Promise<Coordinates> {
  const { lat, lng } = await usersService.getProfile(captainId);
  return searchCentre(city, lat !== null && lng !== null ? { lat, lng } : null);
}

function isoOrNull(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

/** One Team's Strength out of what `getTeamStrengths` returned for it. */
function strengthOf(
  strengths: Map<string, number>,
  { teamId, format }: Pick<TeamAvailabilityRecord, "teamId" | "format">,
): number {
  return strengths.get(teamsService.strengthKey(teamId, format))!;
}

/** Own-team view. The search's real centre is replaced by its city's. */
export function toTeamAvailability(
  record: TeamAvailabilityRecord,
  city: City,
): TeamAvailability {
  return {
    id: record.id,
    teamId: record.teamId,
    createdById: record.createdById,
    startAt: record.startAt.toISOString(),
    endAt: record.endAt.toISOString(),
    format: record.format,
    city,
    approximateArea: cityArea(city),
    radiusKm: record.radiusKm,
    eloTolerance: record.eloTolerance,
    message: record.message,
    status: record.status,
    expiresAt: record.expiresAt.toISOString(),
    matchedAt: isoOrNull(record.matchedAt),
    cancelledAt: isoOrNull(record.cancelledAt),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

/** Opponent-facing view: no creator, private preferences, or raw coordinates. */
export function toPublicTeamAvailability(
  record: TeamAvailabilityRecord,
  city: City,
): PublicTeamAvailability {
  return {
    id: record.id,
    teamId: record.teamId,
    startAt: record.startAt.toISOString(),
    endAt: record.endAt.toISOString(),
    format: record.format,
    city,
    approximateArea: cityArea(city),
    message: record.message,
  };
}

/**
 * Creates a new looking-for-match window.
 * Only the active captain of the team may create availability.
 * A team may not have overlapping OPEN windows.
 */
export async function createAvailability(
  actorId: string,
  input: CreateTeamAvailabilityInput,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<TeamAvailability> {
  // 1. Authorize: only active captain
  await teamsService.assertActiveCaptain(input.teamId, actorId);

  // 2. Validate input and lead-time against the clock
  const schema = buildCreateTeamAvailabilitySchema(() => now);
  const payload = schema.parse(input);

  const startAt = new Date(payload.startAt);
  const endAt = new Date(payload.endAt);

  // The city decides the centre. Older apps send only an origin, which the schema then requires.
  const city = await cityOf({ teamId: payload.teamId, city: payload.city ?? null });
  assertCitiesOpen([city]);
  const centre = payload.city ? await searchCentreFor(actorId, payload.city) : payload.origin!;

  const execute = async (client: RepositoryContext) => {
    // 3. Serialize concurrent creates for the same team via transaction-level advisory lock
    await repo.acquireTeamAvailabilityLock(payload.teamId, client);

    // 4. Enforce no overlapping OPEN windows for this team
    const existing = await repo.listAvailabilityByTeams(
      [payload.teamId],
      { statuses: ["OPEN"] },
      client,
    );
    assertNoOpenOverlap({ startAt, endAt }, existing);

    // 5. Persist availability record
    const record = await repo.createAvailability(
      {
        teamId: payload.teamId,
        createdById: actorId,
        startAt,
        endAt,
        format: payload.format,
        city: payload.city,
        originLat: centre.lat,
        originLng: centre.lng,
        radiusKm: payload.radiusKm,
        eloTolerance: payload.eloTolerance,
        message: payload.message,
        expiresAt: startAt,
      },
      client,
    );

    return toTeamAvailability(record, city);
  };

  try {
    const result = tx ? await execute(tx) : await withTransaction(execute);
    const deadline =
      new Date(result.expiresAt) < new Date(result.endAt)
        ? new Date(result.expiresAt)
        : new Date(result.endAt);
    await tryEnqueueLifecycleJob("availability-expiry", result.id, deadline);
    return result;
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      throw err;
    }
    const errMessage = err instanceof Error ? err.message : String(err);
    const errCode = (err as { code?: string })?.code;
    if (
      errCode === "P2002" ||
      errCode === "P2010" ||
      errMessage.includes("team_availabilities_no_overlapping_open") ||
      errMessage.includes("exclusion")
    ) {
      throw new HttpError(
        409,
        "Team already has an open availability that overlaps with this time window",
      );
    }
    throw err;
  }
}

/**
 * Lists all availabilities for the teams where actorId is an active member.
 */
export async function listMyAvailability(
  actorId: string,
  tx?: RepositoryContext,
): Promise<TeamAvailability[]> {
  const myTeams = await teamsService.getMyTeams(actorId);
  const teamIds = myTeams.map((t) => t.id);
  if (teamIds.length === 0) {
    return [];
  }
  const records = await repo.listAvailabilityByTeams(teamIds, {}, tx);
  const homeCities = new Map(myTeams.map((team) => [team.id, team.city]));
  return records.map((record) => toTeamAvailability(record, record.city ?? homeCities.get(record.teamId)!));
}

/**
 * Retrieves a single availability for an active member of the team.
 */
export async function getAvailability(
  actorId: string,
  id: string,
  tx?: RepositoryContext,
): Promise<TeamAvailability> {
  const availability = await repo.findAvailabilityById(id, tx);
  if (!availability) {
    throw new HttpError(404, "Availability not found");
  }

  const myTeams = await teamsService.getMyTeams(actorId);
  const team = myTeams.find((t) => t.id === availability.teamId);
  if (!team) {
    throw new HttpError(403, "You do not have access to this availability");
  }

  return toTeamAvailability(availability, availability.city ?? team.city);
}

/**
 * Updates an OPEN team availability.
 * Only the active captain can update.
 * Allows adjusting format, time window, city, radius, Strength range (`eloTolerance`), or message.
 * Another city moves the centre and the radius; any other edit leaves both alone.
 * A window holds one Captain's words and location, so deleting their account can erase them: one a
 * former Captain published becomes the editor's, centre included, once none of its text is theirs.
 */
export async function updateAvailability(
  actorId: string,
  id: string,
  input: UpdateTeamAvailabilityInput,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<TeamAvailability> {
  const availability = await repo.findAvailabilityById(id, tx);
  if (!availability) {
    throw new HttpError(404, "Availability not found");
  }

  await teamsService.assertActiveCaptain(availability.teamId, actorId);

  if (availability.status !== "OPEN") {
    throw new HttpError(
      409,
      `Cannot edit availability with status ${availability.status}`,
    );
  }

  const schema = buildUpdateTeamAvailabilitySchema(() => now);
  const payload = schema.parse(input);

  const newStartAt = payload.startAt
    ? new Date(payload.startAt)
    : availability.startAt;
  const newEndAt = payload.endAt
    ? new Date(payload.endAt)
    : availability.endAt;

  // Validate duration if times are provided
  const durationMinutes =
    (newEndAt.getTime() - newStartAt.getTime()) / (60 * 1000);
  if (
    durationMinutes < AVAILABILITY_MIN_DURATION_MINUTES ||
    durationMinutes > AVAILABILITY_MAX_DURATION_MINUTES
  ) {
    throw new HttpError(
      400,
      `Availability must last between ${AVAILABILITY_MIN_DURATION_MINUTES} and ${AVAILABILITY_MAX_DURATION_MINUTES} minutes`,
    );
  }

  // If startAt is updated and changed, enforce lead time
  if (
    payload.startAt &&
    newStartAt.getTime() !== availability.startAt.getTime()
  ) {
    const minStart =
      now.getTime() + AVAILABILITY_MIN_LEAD_TIME_HOURS * 60 * 60 * 1000;
    if (newStartAt.getTime() < minStart) {
      throw new HttpError(
        400,
        `Availability must start at least ${AVAILABILITY_MIN_LEAD_TIME_HOURS} hours from now`,
      );
    }
  }

  const currentCity = await cityOf(availability);
  const newCity = payload.city !== undefined && payload.city !== currentCity ? payload.city : undefined;
  if (newCity) assertCitiesOpen([newCity]);
  // Without a new city only an older app moves the centre, and only of a window without a city.
  const givenOrigin = availability.city === null ? payload.origin : undefined;
  const message = payload.message === undefined ? availability.message : payload.message;
  const isPublisher = availability.createdById === actorId;
  const takesOver = !isPublisher && (!message || message !== availability.message);
  let newCentre: Coordinates | undefined = givenOrigin;
  if (!isPublisher && !takesOver) {
    newCentre = newCity || givenOrigin ? searchCentre(newCity ?? currentCity, null) : undefined;
  } else if (newCity || (takesOver && !givenOrigin)) {
    newCentre = await searchCentreFor(actorId, newCity ?? currentCity);
  }

  const execute = async (client: RepositoryContext) => {
    await repo.acquireTeamAvailabilityLock(availability.teamId, client);

    const existing = await repo.listAvailabilityByTeams(
      [availability.teamId],
      { statuses: ["OPEN"] },
      client,
    );
    assertNoOpenOverlap(
      { startAt: newStartAt, endAt: newEndAt },
      existing,
      availability.id,
    );

    const updated = await repo.updateAvailability(
      availability.id,
      {
        createdById: takesOver ? actorId : undefined,
        format: payload.format,
        startAt: newStartAt,
        endAt: newEndAt,
        city: newCity,
        originLat: newCentre?.lat,
        originLng: newCentre?.lng,
        radiusKm: payload.radiusKm ?? (newCity && CITIES[newCity].startingRadiusKm),
        eloTolerance: payload.eloTolerance,
        message: payload.message !== undefined ? payload.message : undefined,
        expiresAt: newStartAt,
      },
      client,
    );

    return toTeamAvailability(updated, newCity ?? currentCity);
  };

  try {
    const result = tx ? await execute(tx) : await withTransaction(execute);
    const deadline =
      new Date(result.expiresAt) < new Date(result.endAt)
        ? new Date(result.expiresAt)
        : new Date(result.endAt);
    await tryEnqueueLifecycleJob("availability-expiry", result.id, deadline);
    return result;
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      throw err;
    }
    const errMessage = err instanceof Error ? err.message : String(err);
    const errCode = (err as { code?: string })?.code;
    if (
      errCode === "P2002" ||
      errCode === "P2010" ||
      errMessage.includes("team_availabilities_no_overlapping_open") ||
      errMessage.includes("exclusion")
    ) {
      throw new HttpError(
        409,
        "Team already has an open availability that overlaps with this time window",
      );
    }
    throw err;
  }
}

/**
 * Cancels a team availability.
 * Only the active captain can cancel.
 * Cancellation is idempotent; MATCHED availability cannot be cancelled through this command.
 */
export async function cancelAvailability(
  actorId: string,
  id: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<TeamAvailability> {
  const availability = await repo.findAvailabilityById(id, tx);
  if (!availability) {
    throw new HttpError(404, "Availability not found");
  }

  await teamsService.assertActiveCaptain(availability.teamId, actorId);
  assertCanCancelAvailability(availability.status);

  if (availability.status === "CANCELLED") {
    return toTeamAvailability(availability, await cityOf(availability));
  }

  const updated = await repo.updateAvailability(
    id,
    { status: "CANCELLED", cancelledAt: now },
    tx,
  );

  return toTeamAvailability(updated, await cityOf(updated));
}

/**
 * Marks due OPEN availabilities as EXPIRED (when endAt or expiresAt is past now).
 * Idempotent.
 */
export async function expireDueAvailability(
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<{ count: number }> {
  return repo.expireDueAvailabilities(now, tx);
}

/**
 * Returns eligible recommended opponents for an availability window.
 * Requires the availability team's active captain.
 * Results are sorted by score descending, then distance ascending, then team ID for deterministic ties.
 * Results are paginated.
 */
export async function getRecommendations(
  actorId: string,
  availabilityId: string,
  query: PaginationQuery = { page: 1, pageSize: 20 },
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<PaginatedRecommendations> {
  // 1. Expire due availabilities before computing recommendations so DB status is fresh
  await expireDueAvailability(now, tx);

  const searching = await repo.findAvailabilityById(availabilityId, tx);
  if (!searching) {
    throw new HttpError(404, "Availability not found");
  }

  // 2. Authorize: requires the availability team's active captain
  await teamsService.assertActiveCaptain(searching.teamId, actorId);

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;

  // 3. If searching availability is not OPEN or is past its deadline, return empty recommendations
  const isDue =
    searching.endAt.getTime() <= now.getTime() ||
    searching.expiresAt.getTime() <= now.getTime();
  if (searching.status !== "OPEN" || isDue) {
    return { items: [], page, pageSize, total: 0, yourStrength: null };
  }

  // 4. Retrieve searching team, searching rating, and candidate availabilities in parallel
  const [searchingTeam, searchingRating, candidates] = await Promise.all([
    teamsService.getTeam(searching.teamId),
    ratingsService.getTeamRating(searching.teamId, tx),
    repo.findCandidateAvailabilities(
      {
        excludeTeamId: searching.teamId,
        format: searching.format,
        startAt: searching.startAt,
        endAt: searching.endAt,
      },
      tx,
    ),
  ]);

  const searchingElo = searchingRating.rating;
  const searchingHasCaptain = searchingTeam.members.some(
    (m) => m.teamRole === "CAPTAIN" || m.role === "CAPTAIN",
  );

  if (searchingTeam.status !== "ACTIVE" || !searchingHasCaptain) {
    return { items: [], page, pageSize, total: 0, yourStrength: null };
  }

  // 5. Batch retrieve candidate teams, ratings, and reliability in single queries (O(1) queries)
  const candidateTeamIds = Array.from(new Set(candidates.map((c) => c.teamId)));
  const [candidateTeamsMap, candidateRatingsMap, candidateReliabilitiesMap, strengths] = await Promise.all([
    teamsService.getTeamsBatch(candidateTeamIds),
    ratingsService.getTeamRatingsBatch(candidateTeamIds, tx),
    bookingsService.getTeamReliabilityBatch(candidateTeamIds, tx),
    teamsService.getTeamStrengths(
      [searching.teamId, ...candidateTeamIds].map((teamId) => ({ teamId, format: searching.format })),
      tx,
    ),
  ]);
  const yourStrength = strengthOf(strengths, searching);

  const eligible: OpponentRecommendation[] = [];

  for (const candidate of candidates) {
    const candidateTeam = candidateTeamsMap.get(candidate.teamId);
    if (!candidateTeam) {
      continue;
    }

    const candidateRating = candidateRatingsMap.get(candidate.teamId);
    const candidateElo = candidateRating?.rating ?? candidateTeam.skillRating ?? 1000;
    const candidateStrength = strengthOf(strengths, candidate);
    const candidateHasCaptain = candidateTeam.members.some(
      (m) => m.teamRole === "CAPTAIN" || m.role === "CAPTAIN",
    );

    const check = checkRecommendationEligibility(
      {
        team: {
          id: searching.teamId,
          isActive: searchingTeam.status === "ACTIVE",
          hasActiveCaptain: searchingHasCaptain,
          strength: yourStrength,
        },
        availability: {
          status: searching.status,
          format: searching.format,
          startAt: searching.startAt,
          endAt: searching.endAt,
          origin: { lat: searching.originLat, lng: searching.originLng },
          radiusKm: searching.radiusKm,
          eloTolerance: searching.eloTolerance,
        },
      },
      {
        team: {
          id: candidateTeam.id,
          isActive: candidateTeam.status === "ACTIVE",
          hasActiveCaptain: candidateHasCaptain,
          strength: candidateStrength,
        },
        availability: {
          status: candidate.status,
          format: candidate.format,
          startAt: candidate.startAt,
          endAt: candidate.endAt,
          origin: { lat: candidate.originLat, lng: candidate.originLng },
          radiusKm: candidate.radiusKm,
          eloTolerance: candidate.eloTolerance,
        },
      },
    );

    if (!check.eligible) {
      continue;
    }

    const strengthDifference = check.strengthDifference!;
    const eloDifference = Math.abs(searchingElo - candidateElo);
    // Whole kilometres before anything is worked out from it: the scores would give away a
    // Captain's saved location as well as the distance would. Rounded up, because an opponent is
    // eligible up to a whole radius: 5.3 km as "5" would leave a radius of 5 to say it's more.
    const dist = Math.ceil(check.distanceKm!);
    const mutualRange = check.mutualStrengthRange!;
    const mutualRad = check.mutualRadiusKm!;

    const score = scoreRecommendation({
      strengthDifference,
      mutualStrengthRange: mutualRange,
      distanceKm: dist,
      mutualRadiusKm: mutualRad,
    });

    const overlapStart = new Date(
      Math.max(searching.startAt.getTime(), candidate.startAt.getTime()),
    ).toISOString();
    const overlapEnd = new Date(
      Math.min(searching.endAt.getTime(), candidate.endAt.getTime()),
    ).toISOString();
    const overlapMins = check.overlapMinutes!;

    const strengthScore = closeness(strengthDifference, mutualRange);
    const distanceScore = closeness(dist, mutualRad);

    const teamSummary: RecommendedTeamSummary = {
      id: candidateTeam.id,
      name: candidateTeam.name,
      logoUrl: candidateTeam.logoUrl,
      elo: candidateElo,
      strength: candidateStrength,
    };

    const candidateReliability = candidateReliabilitiesMap.get(candidate.teamId) ?? null;

    eligible.push({
      availabilityId: candidate.id,
      team: teamSummary,
      teamSummary,
      overlappingWindow: {
        startAt: overlapStart,
        endAt: overlapEnd,
        durationMinutes: overlapMins,
      },
      format: candidate.format,
      distanceKm: dist,
      eloDifference,
      score,
      explanation: {
        eloDifference,
        strengthDifference,
        distanceKm: dist,
        format: candidate.format,
        overlapMinutes: overlapMins,
        opponentReliability: candidateReliability?.label ?? "NEW",
        eloScore: strengthScore,
        strengthScore,
        distanceScore,
      },
      reliability: candidateReliability,
    });
  }

  // 6. Sort score descending, then distance ascending, then team ID for deterministic ties
  eligible.sort((a, b) => {
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    if (a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    const teamCmp = a.team.id.localeCompare(b.team.id);
    if (teamCmp !== 0) {
      return teamCmp;
    }
    return a.availabilityId.localeCompare(b.availabilityId);
  });

  // 7. Paginate
  const total = eligible.length;
  const startIdx = (page - 1) * pageSize;
  const items = eligible.slice(startIdx, startIdx + pageSize);

  return { items, page, pageSize, total, yourStrength };
}

// ---------------------------------------------------------------------------
// Match Challenge Lifecycle (Milestone 07)
// ---------------------------------------------------------------------------

export function toMatchChallengeResponse(
  record: MatchChallengeRecord,
): MatchChallengeResponse {
  const result: MatchChallengeResponse = {
    id: record.id,
    challengerTeamId: record.challengerTeamId,
    opponentTeamId: record.opponentTeamId,
    challengerAvailabilityId: record.challengerAvailabilityId,
    opponentAvailabilityId: record.opponentAvailabilityId,
    organizerUserId: record.organizerUserId,
    format: record.format,
    startAt: record.startAt.toISOString(),
    endAt: record.endAt.toISOString(),
    city: record.city,
    approximateArea: cityArea(record.city),
    radiusKm: record.radiusKm,
    responseDeadline: record.responseDeadline.toISOString(),
    bookingDeadline: isoOrNull(record.bookingDeadline),
    status: record.status,
    message: record.message ?? null,
    respondedAt: isoOrNull(record.respondedAt),
    cancelledAt: isoOrNull(record.cancelledAt),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
  return matchChallengeResponseSchema.parse(result);
}

function isZodError(
  error: unknown,
): error is z.ZodError | { name: "ZodError"; issues: z.ZodIssue[] } {
  if (error instanceof z.ZodError) return true;
  if (typeof error !== "object" || error === null) return false;
  const candidate = error as { name?: unknown; issues?: unknown };
  return candidate.name === "ZodError" && Array.isArray(candidate.issues);
}

/**
 * Creates a match challenge between two open, eligible availability windows.
 * Requires actor to captain the challenger. Opponent must have an active captain.
 * Computes canonical overlap snapshot and locked response deadline.
 * Idempotent: repeated calls with matching input return the same challenge.
 * Does not modify availability rows on send.
 */
export async function createChallenge(
  actorId: string,
  input: CreateMatchChallengeInput,
  now: Date = new Date(),
  txOrIdempotencyKey?: RepositoryContext | string,
  maybeIdempotencyKey?: string,
): Promise<MatchChallengeResponse> {
  let tx: RepositoryContext | undefined;
  let idempotencyKey: string | undefined;

  if (typeof txOrIdempotencyKey === "string") {
    idempotencyKey = txOrIdempotencyKey;
  } else {
    tx = txOrIdempotencyKey;
    idempotencyKey = maybeIdempotencyKey;
  }

  let parsedInput: CreateMatchChallengeInput;
  try {
    parsedInput = createMatchChallengeSchema.parse(input);
  } catch (err) {
    if (isZodError(err)) {
      throw new HttpError(
        422,
        err.issues.map((i) => i.message).join("; "),
        "CONDITIONS_VIOLATION",
        { issues: err.issues },
      );
    }
    throw err;
  }

  // 1. Check idempotency record first (fast return on retry)
  const scope = "matchmaking:challenge:create";
  const key =
    idempotencyKey ??
    `${parsedInput.challengerAvailabilityId}:${parsedInput.opponentAvailabilityId}`;
  const requestPayload = {
    actorId,
    challengerAvailabilityId: parsedInput.challengerAvailabilityId,
    opponentAvailabilityId: parsedInput.opponentAvailabilityId,
    message: parsedInput.message ?? null,
  };
  const requestHash = hashIdempotencyRequest(requestPayload);

  const cached = await readIdempotentResult(actorId, scope, key);
  if (cached) {
    if (cached.requestHash !== requestHash) {
      throw new HttpError(
        409,
        "Idempotency key was already used for a different request",
        "CONFLICT",
        { scope, key },
      );
    }
    return cached.responseBody as MatchChallengeResponse;
  }

  // 2. Fetch both availability rows
  let [challengerAvail, opponentAvail] = await Promise.all([
    repo.findAvailabilityById(parsedInput.challengerAvailabilityId, tx),
    repo.findAvailabilityById(parsedInput.opponentAvailabilityId, tx),
  ]);

  if (!challengerAvail || !opponentAvail) {
    throw new HttpError(404, "Availability not found");
  }

  // 3. Authorize actor: actor must be active captain of the challenger team
  await teamsService.assertActiveCaptain(challengerAvail.teamId, actorId);

  // 4. Reject self-challenge
  if (
    challengerAvail.teamId === opponentAvail.teamId ||
    (parsedInput.opponentTeamId &&
      parsedInput.opponentTeamId === challengerAvail.teamId) ||
    (parsedInput.challengerTeamId &&
      parsedInput.opponentTeamId &&
      parsedInput.challengerTeamId === parsedInput.opponentTeamId)
  ) {
    throw new HttpError(
      422,
      "Cannot challenge own team",
      "CONDITIONS_VIOLATION",
    );
  }

  if (
    parsedInput.challengerTeamId &&
    parsedInput.challengerTeamId !== challengerAvail.teamId
  ) {
    throw new HttpError(
      422,
      "Challenger team does not match availability",
      "CONDITIONS_VIOLATION",
    );
  }
  if (
    parsedInput.opponentTeamId &&
    parsedInput.opponentTeamId !== opponentAvail.teamId
  ) {
    throw new HttpError(
      422,
      "Opponent team does not match availability",
      "CONDITIONS_VIOLATION",
    );
  }

  // 5. Verify both availability rows are OPEN and not expired (stale recommendation)
  if (challengerAvail.status !== "OPEN" || opponentAvail.status !== "OPEN") {
    throw new HttpError(
      409,
      "Availability window is no longer open",
      "CONFLICT",
    );
  }

  if (
    challengerAvail.endAt.getTime() <= now.getTime() ||
    challengerAvail.expiresAt.getTime() <= now.getTime() ||
    opponentAvail.endAt.getTime() <= now.getTime() ||
    opponentAvail.expiresAt.getTime() <= now.getTime()
  ) {
    throw new HttpError(
      409,
      "Availability window has expired",
      "CONFLICT",
    );
  }

  const execute = async (client: RepositoryContext) => {
    // Lock the same two availability rows in deterministic order used by
    // acceptance, then reload them. Recommendations are only a snapshot.
    const sortedAvailabilityIds = [
      parsedInput.challengerAvailabilityId,
      parsedInput.opponentAvailabilityId,
    ].sort();
    for (const availabilityId of sortedAvailabilityIds) {
      await repo.acquireAvailabilityLock(availabilityId, client);
    }

    [challengerAvail, opponentAvail] = await Promise.all([
      repo.findAvailabilityById(parsedInput.challengerAvailabilityId, client),
      repo.findAvailabilityById(parsedInput.opponentAvailabilityId, client),
    ]);
    if (!challengerAvail || !opponentAvail) {
      throw new HttpError(404, "Availability not found");
    }

    await teamsService.assertActiveCaptain(challengerAvail.teamId, actorId);

    if (
      challengerAvail.teamId === opponentAvail.teamId ||
      (parsedInput.opponentTeamId &&
        parsedInput.opponentTeamId === challengerAvail.teamId) ||
      (parsedInput.challengerTeamId &&
        parsedInput.opponentTeamId &&
        parsedInput.challengerTeamId === parsedInput.opponentTeamId)
    ) {
      throw new HttpError(422, "Cannot challenge own team", "CONDITIONS_VIOLATION");
    }
    if (
      parsedInput.challengerTeamId &&
      parsedInput.challengerTeamId !== challengerAvail.teamId
    ) {
      throw new HttpError(422, "Challenger team does not match availability", "CONDITIONS_VIOLATION");
    }
    if (
      parsedInput.opponentTeamId &&
      parsedInput.opponentTeamId !== opponentAvail.teamId
    ) {
      throw new HttpError(422, "Opponent team does not match availability", "CONDITIONS_VIOLATION");
    }
    if (challengerAvail.status !== "OPEN" || opponentAvail.status !== "OPEN") {
      throw new HttpError(409, "Availability window is no longer open", "CONFLICT");
    }
    if (
      challengerAvail.endAt.getTime() <= now.getTime() ||
      challengerAvail.expiresAt.getTime() <= now.getTime() ||
      opponentAvail.endAt.getTime() <= now.getTime() ||
      opponentAvail.expiresAt.getTime() <= now.getTime()
    ) {
      throw new HttpError(409, "Availability window has expired", "CONFLICT");
    }

    const [challengerTeam, opponentTeam] = await Promise.all([
      teamsService.getTeam(challengerAvail.teamId),
      teamsService.getTeam(opponentAvail.teamId),
    ]);
    const strengths = await teamsService.getTeamStrengths(
      [challengerAvail, opponentAvail].map(({ teamId, format }) => ({ teamId, format })),
      client,
    );
    if (challengerTeam.status !== "ACTIVE" || opponentTeam.status !== "ACTIVE") {
      throw new HttpError(422, "Both teams must be active", "CONDITIONS_VIOLATION");
    }
    const lockedOpponentHasCaptain = opponentTeam.members.some(
      (m) => m.teamRole === "CAPTAIN" || m.role === "CAPTAIN",
    );
    if (!lockedOpponentHasCaptain) {
      throw new HttpError(422, "Opponent team has no active captain", "CONDITIONS_VIOLATION");
    }
    const lockedEligibility = checkRecommendationEligibility(
      {
        team: { id: challengerTeam.id, isActive: true, hasActiveCaptain: true, strength: strengthOf(strengths, challengerAvail) },
        availability: {
          status: challengerAvail.status,
          format: challengerAvail.format,
          startAt: challengerAvail.startAt,
          endAt: challengerAvail.endAt,
          origin: { lat: challengerAvail.originLat, lng: challengerAvail.originLng },
          radiusKm: challengerAvail.radiusKm,
          eloTolerance: challengerAvail.eloTolerance,
        },
      },
      {
        team: { id: opponentTeam.id, isActive: true, hasActiveCaptain: lockedOpponentHasCaptain, strength: strengthOf(strengths, opponentAvail) },
        availability: {
          status: opponentAvail.status,
          format: opponentAvail.format,
          startAt: opponentAvail.startAt,
          endAt: opponentAvail.endAt,
          origin: { lat: opponentAvail.originLat, lng: opponentAvail.originLng },
          radiusKm: opponentAvail.radiusKm,
          eloTolerance: opponentAvail.eloTolerance,
        },
      },
    );
    if (!lockedEligibility.eligible) {
      throw new HttpError(422, `Incompatible match conditions: ${lockedEligibility.reason}`, "CONDITIONS_VIOLATION");
    }

    const overlapStart = new Date(
      Math.max(challengerAvail.startAt.getTime(), opponentAvail.startAt.getTime()),
    );
    const overlapEnd = new Date(
      Math.min(challengerAvail.endAt.getTime(), opponentAvail.endAt.getTime()),
    );
    const responseDeadline = calculateChallengeResponseDeadline(now, overlapStart);
    if (responseDeadline.getTime() <= now.getTime()) {
      throw new HttpError(
        422,
        "Challenge response deadline must be in the future",
        "CONDITIONS_VIOLATION",
      );
    }

    // Double-check idempotency record inside transaction
    const inTxCached = await readIdempotentResult(actorId, scope, key);
    if (inTxCached) {
      if (inTxCached.requestHash !== requestHash) {
        throw new HttpError(
          409,
          "Idempotency key was already used for a different request",
          "CONFLICT",
          { scope, key },
        );
      }
      return inTxCached.responseBody as MatchChallengeResponse;
    }

    // Check duplicate pending challenge between these availability rows
    const existingPending = await repo.findPendingChallengeByAvailabilities(
      challengerAvail.id,
      opponentAvail.id,
      client,
    );
    if (existingPending) {
      throw new HttpError(
        409,
        "A pending challenge already exists between these availability windows",
        "CONFLICT",
      );
    }

    // The agreed area is the challenger window's city, never where its search started.
    const city = challengerAvail.city ?? challengerTeam.city;
    const agreedArea = cityArea(city);

    // Persist challenge: snapshotted agreed conditions, responseDeadline computed, bookingDeadline null.
    // Note: Availability state is NOT modified on send.
    const created = await repo.createChallenge(
      {
        challengerTeamId: challengerAvail.teamId,
        opponentTeamId: opponentAvail.teamId,
        challengerAvailabilityId: challengerAvail.id,
        opponentAvailabilityId: opponentAvail.id,
        organizerUserId: actorId,
        format: challengerAvail.format,
        startAt: overlapStart,
        endAt: overlapEnd,
        city,
        originLat: agreedArea.lat,
        originLng: agreedArea.lng,
        radiusKm: CITIES[city].startingRadiusKm,
        responseDeadline,
        bookingDeadline: null,
        status: "PENDING",
        message: parsedInput.message ?? null,
      },
      client,
    );

    const opponentCaptainId = opponentTeam.members.find(
      (m) => m.teamRole === "CAPTAIN" || m.role === "CAPTAIN",
    )?.userId;
    if (opponentCaptainId) {
      await notificationsService.recordOutboxEvent(
        `challenge:received:${created.id}`,
        "challenge.received",
        {
          challengeId: created.id,
          challengerTeamId: challengerAvail.teamId,
          challengerTeamName: challengerTeam.name,
          opponentTeamId: opponentAvail.teamId,
          opponentCaptainId,
          organizerUserId: actorId,
        },
        client,
      );
    }

    const challengeResponse = toMatchChallengeResponse(created);

    await storeIdempotentResult(
      {
        actorId,
        scope,
        key,
        requestHash,
        resourceType: "MatchChallenge",
        resourceId: created.id,
        responseStatus: 201,
        responseBody: challengeResponse,
        expiresAt: responseDeadline,
      },
      client,
    );

    return challengeResponse;
  };

  try {
    const result = tx ? await execute(tx) : await withTransaction(execute);
    await enqueueChallengeJobs(result);
    return result;
  } catch (err: unknown) {
    if (err instanceof HttpError) {
      throw err;
    }
    const errMessage = err instanceof Error ? err.message : String(err);
    const errCode = (err as { code?: string })?.code;
    if (
      errCode === "P2002" ||
      errMessage.includes("match_challenges_pending_pair_unique")
    ) {
      throw new HttpError(
        409,
        "A pending challenge already exists between these availability windows",
        "CONFLICT",
      );
    }
    if (errMessage.includes("match_challenges_different_teams_check")) {
      throw new HttpError(
        422,
        "Cannot challenge own team",
        "CONDITIONS_VIOLATION",
      );
    }
    throw err;
  }
}

type ChallengeTimes = Pick<
  MatchChallengeRecord,
  "status" | "createdAt" | "respondedAt" | "responseDeadline" | "bookingDeadline"
>;

/** What a challenge waits for: the opponent's answer, or the Organizer's Booking once accepted. */
function challengeAction(challenge: ChallengeTimes): DueAction | null {
  if (challenge.status === "PENDING") {
    return {
      from: challenge.createdAt,
      deadline: challenge.responseDeadline,
      hoursBefore: REMINDER_HOURS.answerChallenge,
    };
  }
  if (challenge.status === "ACCEPTED" && challenge.bookingDeadline) {
    return {
      from: challenge.respondedAt ?? challenge.createdAt,
      deadline: challenge.bookingDeadline,
      hoursBefore: REMINDER_HOURS.requestBooking,
    };
  }
  return null;
}

/** Queues a challenge's expiry at the deadline it waits for, and the reminder before it. */
async function enqueueChallengeJobs(challenge: MatchChallengeResponse): Promise<void> {
  const action = challengeAction({
    status: challenge.status,
    createdAt: new Date(challenge.createdAt),
    respondedAt: challenge.respondedAt ? new Date(challenge.respondedAt) : null,
    responseDeadline: new Date(challenge.responseDeadline),
    bookingDeadline: challenge.bookingDeadline ? new Date(challenge.bookingDeadline) : null,
  });
  if (!action) return;
  const remindAt = reminderTime(action);
  await Promise.all([
    tryEnqueueLifecycleJob("challenge-expiry", challenge.id, action.deadline),
    remindAt && tryEnqueueLifecycleJob("challenge-reminder", challenge.id, remindAt),
  ]);
}

/**
 * Reminds the one Captain an unfinished challenge waits for: the opponent's to answer it, or the
 * Organizer to request a Booking. Does nothing unless the reminder is due now.
 */
export async function sendChallengeReminder(
  challengeId: string,
  clock: () => Date = () => new Date(),
  tx?: RepositoryContext,
): Promise<{ sent: boolean }> {
  const execute = async (client: RepositoryContext) => {
    // Answering, cancelling and requesting a Booking all wait for this lock.
    await repo.lockChallengeById(challengeId, client);
    const now = clock(); // the deadline can pass while waiting for the lock
    const challenge = await repo.findChallengeWithTeams(challengeId, client);
    const action = challenge && challengeAction(challenge);
    if (!action || !isReminderDue(action, now)) return { sent: false };
    const deadline = action.deadline.toISOString();

    if (challenge.status === "PENDING") {
      // An archived Team can't answer.
      if (challenge.opponentTeam.status === "ARCHIVED") return { sent: false };
      const sent = await notificationsService.sendReminder(
        `challenge:reminder:${challengeId}`,
        {
          eventType: "challenge.reminder",
          recipientUserId: await teamsService.getActiveCaptainId(challenge.opponentTeamId, client),
          deadline,
          challengeId,
          challengerTeamName: challenge.challengerTeam.name,
        },
        now,
        client,
      );
      return { sent };
    }

    const booked = await bookingsService.getChallengeIdsWithBlockingBooking([challengeId], client);
    if (booked.has(challengeId)) return { sent: false };
    const sent = await notificationsService.sendReminder(
      `booking:reminder:${challengeId}`,
      {
        eventType: "booking.reminder",
        recipientUserId: challenge.organizerUserId,
        deadline,
        challengeId,
        opponentTeamName: challenge.opponentTeam.name,
      },
      now,
      client,
    );
    return { sent };
  };
  return tx ? execute(tx) : withTransaction(execute);
}

/**
 * Accepts a match challenge.
 * Only the opponent captain may accept.
 * Acceptance atomically:
 * - Sets both availability rows to MATCHED
 * - Stores respondedAt
 * - Computes bookingDeadline
 * - Sets every other PENDING challenge referencing either matched availability row to EXPIRED.
 * If either availability was matched by another accepted challenge, returns 409 and leaves all rows unchanged.
 * Repeat calls return the current state without duplicate side effects.
 */
export async function acceptChallenge(
  actorId: string,
  challengeId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<MatchChallengeResponse> {
  const challenge = await repo.findChallengeById(challengeId, tx);
  if (!challenge) {
    throw new HttpError(404, "Challenge not found");
  }

  // Only the opponent captain accepts
  await teamsService.assertActiveCaptain(challenge.opponentTeamId, actorId);

  // Repeat commands return current state without duplicate side effects
  if (challenge.status === "ACCEPTED") {
    return toMatchChallengeResponse(challenge);
  }

  if (challenge.status !== "PENDING") {
    throw new HttpError(
      409,
      `Cannot accept challenge with status ${challenge.status}`,
      "CONFLICT",
    );
  }

  if (
    challenge.responseDeadline.getTime() <= now.getTime() ||
    challenge.startAt.getTime() <= now.getTime()
  ) {
    throw new HttpError(409, "Challenge has expired", "CONFLICT");
  }

  const execute = async (client: RepositoryContext) => {
    // Acquire deterministic advisory locks on both availability IDs
    const sortedAvailIds = [
      challenge.challengerAvailabilityId,
      challenge.opponentAvailabilityId,
    ].sort();
    for (const availId of sortedAvailIds) {
      await repo.acquireAvailabilityLock(availId, client);
    }

    // The challenge may have been declined, cancelled, or expired while this
    // request waited for the availability locks. Always decide from the row
    // read inside the transaction.
    const currentChallenge = await repo.findChallengeById(challenge.id, client);
    if (!currentChallenge) {
      throw new HttpError(404, "Challenge not found");
    }
    if (currentChallenge.status === "ACCEPTED") {
      return toMatchChallengeResponse(currentChallenge);
    }
    if (currentChallenge.status !== "PENDING") {
      throw new HttpError(
        409,
        `Cannot accept challenge with status ${currentChallenge.status}`,
        "CONFLICT",
      );
    }
    if (
      currentChallenge.responseDeadline.getTime() <= now.getTime() ||
      currentChallenge.startAt.getTime() <= now.getTime()
    ) {
      throw new HttpError(409, "Challenge has expired", "CONFLICT");
    }

    const [challengerAvail, opponentAvail] = await Promise.all([
      repo.findAvailabilityById(currentChallenge.challengerAvailabilityId, client),
      repo.findAvailabilityById(currentChallenge.opponentAvailabilityId, client),
    ]);

    if (
      !challengerAvail ||
      !opponentAvail ||
      challengerAvail.status !== "OPEN" ||
      opponentAvail.status !== "OPEN"
    ) {
      throw new HttpError(
        409,
        "Availability has already been matched or closed by another challenge",
        "CONFLICT",
      );
    }

    const bookingDeadline = calculateChallengeBookingDeadline(
      now,
      currentChallenge.startAt,
    );

    // Claim the PENDING row before changing availability. If another terminal
    // transition wins, throwing rolls back this transaction without side effects.
    const updatedChallenge = await repo.updateChallengeIfStatus(
      currentChallenge.id,
      "PENDING",
      {
        status: "ACCEPTED",
        respondedAt: now,
        bookingDeadline,
      },
      client,
    );
    if (!updatedChallenge) {
      throw new HttpError(409, "Challenge was updated by another request", "CONFLICT");
    }

    // Atomically set both availability rows MATCHED
    const matchResult = await repo.matchAvailabilities(
      [currentChallenge.challengerAvailabilityId, currentChallenge.opponentAvailabilityId],
      now,
      client,
    );

    if (matchResult.count !== 2) {
      throw new HttpError(
        409,
        "Availability has already been matched or closed by another challenge",
        "CONFLICT",
      );
    }

    // Set every other PENDING challenge referencing either matched availability row to EXPIRED
    await repo.expireOtherPendingChallenges(
      currentChallenge.id,
      [currentChallenge.challengerAvailabilityId, currentChallenge.opponentAvailabilityId],
      client,
    );

    await notificationsService.recordOutboxEvent(
      `challenge:accepted:${updatedChallenge.id}`,
      "challenge.accepted",
      {
        challengeId: updatedChallenge.id,
        challengerTeamId: updatedChallenge.challengerTeamId,
        opponentTeamId: updatedChallenge.opponentTeamId,
        organizerUserId: updatedChallenge.organizerUserId,
      },
      client,
    );

    return toMatchChallengeResponse(updatedChallenge);
  };

  const result = tx ? await execute(tx) : await withTransaction(execute);
  metrics.incrementCounter("challenge_conversion");
  logLifecycleTransition({
    actorId,
    teamId: result.opponentTeamId,
    transition: "challenge.accept",
    previousState: "PENDING",
    nextState: "ACCEPTED",
    metadata: {
      challengeId: result.id,
      challengerTeamId: result.challengerTeamId,
      opponentTeamId: result.opponentTeamId,
    },
  });
  if (result.bookingDeadline) await enqueueChallengeJobs(result);
  return result;
}

/**
 * Declines a match challenge.
 * Only the opponent captain may decline.
 * Repeat calls return current state without duplicate side effects.
 * Does not change unrelated rows.
 */
export async function declineChallenge(
  actorId: string,
  challengeId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<MatchChallengeResponse> {
  const challenge = await repo.findChallengeById(challengeId, tx);
  if (!challenge) {
    throw new HttpError(404, "Challenge not found");
  }

  // Only the opponent captain accepts/declines
  await teamsService.assertActiveCaptain(challenge.opponentTeamId, actorId);

  // Repeat commands return current state without duplicate side effects
  if (challenge.status === "DECLINED") {
    return toMatchChallengeResponse(challenge);
  }

  if (challenge.status !== "PENDING") {
    throw new HttpError(
      409,
      `Cannot decline challenge with status ${challenge.status}`,
      "CONFLICT",
    );
  }

  if (
    challenge.responseDeadline.getTime() <= now.getTime() ||
    challenge.startAt.getTime() <= now.getTime()
  ) {
    throw new HttpError(409, "Challenge has expired", "CONFLICT");
  }

  const execute = async (client: RepositoryContext) => {
    const currentChallenge = await repo.findChallengeById(challenge.id, client);
    if (!currentChallenge) {
      throw new HttpError(404, "Challenge not found");
    }
    if (currentChallenge.status === "DECLINED") {
      return toMatchChallengeResponse(currentChallenge);
    }
    if (currentChallenge.status !== "PENDING") {
      throw new HttpError(
        409,
        `Cannot decline challenge with status ${currentChallenge.status}`,
        "CONFLICT",
      );
    }
    if (
      currentChallenge.responseDeadline.getTime() <= now.getTime() ||
      currentChallenge.startAt.getTime() <= now.getTime()
    ) {
      throw new HttpError(409, "Challenge has expired", "CONFLICT");
    }

    const updated = await repo.updateChallengeIfStatus(
      currentChallenge.id,
      "PENDING",
      { status: "DECLINED", respondedAt: now },
      client,
    );
    if (!updated) {
      throw new HttpError(409, "Challenge was updated by another request", "CONFLICT");
    }
    await notificationsService.recordOutboxEvent(
      `challenge:declined:${updated.id}`,
      "challenge.declined",
      {
        challengeId: updated.id,
        challengerTeamId: updated.challengerTeamId,
        opponentTeamId: updated.opponentTeamId,
        organizerUserId: updated.organizerUserId,
      },
      client,
    );
    return toMatchChallengeResponse(updated);
  };

  const result = tx ? await execute(tx) : await withTransaction(execute);
  return result;
}

/**
 * Cancels a match challenge.
 * Only the organizer cancels PENDING or ACCEPTED before a confirmed booking.
 * Repeat calls return current state without duplicate side effects.
 * Does not change unrelated rows.
 */
export async function cancelChallenge(
  actorId: string,
  challengeId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<MatchChallengeResponse> {
  const challenge = await repo.findChallengeById(challengeId, tx);
  if (!challenge) {
    throw new HttpError(404, "Challenge not found");
  }

  // Only the organizer cancels
  if (challenge.organizerUserId !== actorId) {
    throw new HttpError(
      403,
      "Only the challenge organizer can cancel this challenge",
      "FORBIDDEN",
    );
  }

  // Repeat commands return current state without duplicate side effects
  if (challenge.status === "CANCELLED") {
    return toMatchChallengeResponse(challenge);
  }

  if (challenge.status !== "PENDING" && challenge.status !== "ACCEPTED") {
    throw new HttpError(
      409,
      `Cannot cancel challenge with status ${challenge.status}`,
      "CONFLICT",
    );
  }

  if (challenge.status === "PENDING") {
    if (
      challenge.responseDeadline.getTime() <= now.getTime() ||
      challenge.startAt.getTime() <= now.getTime()
    ) {
      throw new HttpError(409, "Challenge has expired", "CONFLICT");
    }
  } else if (challenge.status === "ACCEPTED") {
    if (
      (challenge.bookingDeadline &&
        challenge.bookingDeadline.getTime() <= now.getTime()) ||
      challenge.startAt.getTime() <= now.getTime()
    ) {
      throw new HttpError(409, "Challenge has expired", "CONFLICT");
    }
  }

  const execute = async (client: RepositoryContext) => {
    const currentChallenge = await repo.findChallengeById(challenge.id, client);
    if (!currentChallenge) {
      throw new HttpError(404, "Challenge not found");
    }
    if (currentChallenge.status === "CANCELLED") {
      return toMatchChallengeResponse(currentChallenge);
    }
    if (currentChallenge.status !== "PENDING" && currentChallenge.status !== "ACCEPTED") {
      throw new HttpError(
        409,
        `Cannot cancel challenge with status ${currentChallenge.status}`,
        "CONFLICT",
      );
    }
    if (
      (currentChallenge.status === "PENDING" &&
        (currentChallenge.responseDeadline.getTime() <= now.getTime() ||
          currentChallenge.startAt.getTime() <= now.getTime())) ||
      (currentChallenge.status === "ACCEPTED" &&
        ((currentChallenge.bookingDeadline &&
          currentChallenge.bookingDeadline.getTime() <= now.getTime()) ||
          currentChallenge.startAt.getTime() <= now.getTime()))
    ) {
      throw new HttpError(409, "Challenge has expired", "CONFLICT");
    }

    const updated = await repo.updateChallengeIfStatus(
      currentChallenge.id,
      currentChallenge.status,
      { status: "CANCELLED", cancelledAt: now },
      client,
    );
    if (!updated) {
      throw new HttpError(409, "Challenge was updated by another request", "CONFLICT");
    }

    await notificationsService.recordOutboxEvent(
      `challenge:cancelled:${updated.id}`,
      "challenge.cancelled",
      {
        challengeId: updated.id,
        challengerTeamId: updated.challengerTeamId,
        opponentTeamId: updated.opponentTeamId,
      },
      client,
    );

    return toMatchChallengeResponse(updated);
  };

  const result = tx ? await execute(tx) : await withTransaction(execute);
  return result;
}

/**
 * Expires challenges whose response or booking deadline has passed.
 * An accepted challenge whose Booking is waiting for the Pitch Owner or
 * confirmed does not expire. Does not change unrelated rows.
 */
export async function expireDueChallenges(
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<{ count: number }> {
  const execute = async (client: RepositoryContext) => {
    const found = await repo.findDueChallenges(now, client);
    const acceptedIds = found.filter((c) => c.status === "ACCEPTED").map((c) => c.id);
    // Ask without a lock first, so challenges kept by a Booking are never locked.
    const booked = await bookingsService.getChallengeIdsWithBlockingBooking(
      acceptedIds,
      client,
    );
    // Lock the candidates, then ask again under the lock: a Booking being created
    // holds its row (skipped, caught by the next sweep), and one that committed
    // since the first read shows up now.
    const locked = new Set(
      await repo.lockAcceptedChallengeIdsSkipLocked(
        acceptedIds.filter((id) => !booked.has(id)),
        client,
      ),
    );
    const bookedNow =
      locked.size > 0
        ? await bookingsService.getChallengeIdsWithBlockingBooking([...locked], client)
        : new Set<string>();
    const toExpire = found.filter(
      (c) => c.status !== "ACCEPTED" || (locked.has(c.id) && !bookedNow.has(c.id)),
    );
    const expiredIds = new Set(
      await repo.expireChallengesByIds(
        toExpire.map((c) => c.id),
        now,
        client,
      ),
    );
    for (const c of toExpire) {
      if (!expiredIds.has(c.id)) continue;
      // Its deadline, not when we noticed: after the worker was down, it is old news already.
      const deadline = (c.status === "PENDING" ? c.responseDeadline : c.bookingDeadline) ?? c.startAt;
      await notificationsService.recordOutboxEvent(
        {
          eventKey: `challenge:expired:${c.id}`,
          eventType: "challenge.expired",
          payload: {
            challengeId: c.id,
            challengerCaptainId: c.organizerUserId,
            challengerTeamId: c.challengerTeamId,
            opponentTeamId: c.opponentTeamId,
          },
          occurredAt: deadline < c.startAt ? deadline : c.startAt,
        },
        client,
      );
    }
    return { count: expiredIds.size };
  };

  return tx ? execute(tx) : withTransaction(execute);
}

export function computeChallengeAvailableActions(
  challenge: MatchChallengeRecord,
  viewerId: string,
  now: Date,
  isOpponentCaptain: boolean,
): ChallengeAction[] {
  const isOrganizer = challenge.organizerUserId === viewerId;
  const isExpired =
    challenge.status === "EXPIRED" ||
    challenge.startAt.getTime() <= now.getTime() ||
    (challenge.status === "PENDING" &&
      challenge.responseDeadline.getTime() <= now.getTime()) ||
    (challenge.status === "ACCEPTED" &&
      challenge.bookingDeadline !== null &&
      challenge.bookingDeadline.getTime() <= now.getTime());

  if (
    isExpired ||
    challenge.status === "DECLINED" ||
    challenge.status === "CANCELLED"
  ) {
    return [];
  }

  const actions: ChallengeAction[] = [];
  if (challenge.status === "PENDING") {
    if (isOpponentCaptain) {
      actions.push("ACCEPT", "DECLINE");
    }
    if (isOrganizer) {
      actions.push("CANCEL");
    }
  } else if (challenge.status === "ACCEPTED") {
    if (isOrganizer) {
      actions.push("CANCEL");
    }
  }

  return actions;
}

export function toMatchChallengeSummary(
  record: MatchChallengeRecord,
  challengerTeam: RecommendedTeamSummary,
  opponentTeam: RecommendedTeamSummary,
  availableActions: ChallengeAction[],
): MatchChallengeSummary {
  return matchChallengeSummarySchema.parse({
    id: record.id,
    challengerTeamId: record.challengerTeamId,
    opponentTeamId: record.opponentTeamId,
    challengerTeam,
    opponentTeam,
    challengerAvailabilityId: record.challengerAvailabilityId,
    opponentAvailabilityId: record.opponentAvailabilityId,
    organizerUserId: record.organizerUserId,
    format: record.format,
    startAt: record.startAt.toISOString(),
    endAt: record.endAt.toISOString(),
    city: record.city,
    approximateArea: cityArea(record.city),
    radiusKm: record.radiusKm,
    responseDeadline: record.responseDeadline.toISOString(),
    bookingDeadline: isoOrNull(record.bookingDeadline),
    status: record.status,
    message: record.message ?? null,
    respondedAt: isoOrNull(record.respondedAt),
    cancelledAt: isoOrNull(record.cancelledAt),
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    availableActions,
  });
}

export function toMatchChallengeDetail(
  record: MatchChallengeRecord,
  challengerTeam: RecommendedTeamSummary,
  opponentTeam: RecommendedTeamSummary,
  availableActions: ChallengeAction[],
): MatchChallengeDetail {
  const summary = toMatchChallengeSummary(
    record,
    challengerTeam,
    opponentTeam,
    availableActions,
  );
  return matchChallengeDetailSchema.parse({
    ...summary,
    conditions: {
      format: record.format,
      startAt: record.startAt.toISOString(),
      endAt: record.endAt.toISOString(),
      city: summary.city,
      approximateArea: summary.approximateArea,
      radiusKm: record.radiusKm,
    },
    overlappingWindow: {
      startAt: record.startAt.toISOString(),
      endAt: record.endAt.toISOString(),
      durationMinutes: Math.round(
        (record.endAt.getTime() - record.startAt.getTime()) / 60000,
      ),
    },
  });
}

/**
 * Retrieves a challenge's full detail for an authorized viewer (member of either team).
 * Computes available actions for the viewer based on role and challenge state.
 */
export async function getChallengeDetail(
  actorId: string,
  challengeId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<MatchChallengeDetail> {
  // Sync expired challenges first
  await expireDueChallenges(now, tx);

  const challenge = await repo.findChallengeById(challengeId, tx);
  if (!challenge) {
    throw new HttpError(404, "Challenge not found");
  }

  const [challengerTeam, opponentTeam] = await Promise.all([
    teamsService.getTeam(challenge.challengerTeamId),
    teamsService.getTeam(challenge.opponentTeamId),
  ]);

  const isChallengerMember = challengerTeam.members.some(
    (m) => m.userId === actorId,
  );
  const isOpponentMember = opponentTeam.members.some(
    (m) => m.userId === actorId,
  );

  if (!isChallengerMember && !isOpponentMember) {
    throw new HttpError(
      403,
      "You do not have access to this challenge",
      "FORBIDDEN",
    );
  }

  const isOpponentCaptain = opponentTeam.members.some(
    (m) =>
      m.userId === actorId &&
      (m.teamRole === "CAPTAIN" || m.role === "CAPTAIN"),
  );

  const { format } = challenge;
  const [challengerRating, opponentRating, strengths] = await Promise.all([
    ratingsService.getTeamRating(challenge.challengerTeamId, tx),
    ratingsService.getTeamRating(challenge.opponentTeamId, tx),
    teamsService.getTeamStrengths(
      [challengerTeam, opponentTeam].map((team) => ({ teamId: team.id, format })),
      tx,
    ),
  ]);

  const challengerSummary: RecommendedTeamSummary = {
    id: challengerTeam.id,
    name: challengerTeam.name,
    logoUrl: challengerTeam.logoUrl,
    elo: challengerRating.rating,
    strength: strengthOf(strengths, { teamId: challengerTeam.id, format }),
  };

  const opponentSummary: RecommendedTeamSummary = {
    id: opponentTeam.id,
    name: opponentTeam.name,
    logoUrl: opponentTeam.logoUrl,
    elo: opponentRating.rating,
    strength: strengthOf(strengths, { teamId: opponentTeam.id, format }),
  };

  const availableActions = computeChallengeAvailableActions(
    challenge,
    actorId,
    now,
    isOpponentCaptain,
  );

  return toMatchChallengeDetail(
    challenge,
    challengerSummary,
    opponentSummary,
    availableActions,
  );
}

/**
 * Received or Sent challenges as `actorId` sees them, each Team with its Strength for that
 * challenge's Format. One read of each kind, however many challenges there are.
 */
async function toChallengeSummaries(
  records: MatchChallengeRecord[],
  actorId: string,
  now: Date,
  tx?: RepositoryContext,
): Promise<MatchChallengeSummary[]> {
  const sides = records.flatMap(({ challengerTeamId, opponentTeamId, format }) => [
    { teamId: challengerTeamId, format },
    { teamId: opponentTeamId, format },
  ]);
  const teamIds = Array.from(new Set(sides.map((side) => side.teamId)));
  const [teamsMap, ratingsMap, strengths] = await Promise.all([
    teamsService.getTeamsBatch(teamIds),
    ratingsService.getTeamRatingsBatch(teamIds, tx),
    teamsService.getTeamStrengths(sides, tx),
  ]);

  return records.map((record) => {
    const summaryOf = (teamId: string): RecommendedTeamSummary => {
      const team = teamsMap.get(teamId);
      return {
        id: teamId,
        name: team?.name ?? "Unknown Team",
        logoUrl: team?.logoUrl ?? null,
        elo: ratingsMap.get(teamId)?.rating ?? STARTING_ELO,
        strength: strengthOf(strengths, { teamId, format: record.format }),
      };
    };
    const isOpponentCaptain =
      teamsMap.get(record.opponentTeamId)?.members.some(
        (m) =>
          m.userId === actorId &&
          (m.teamRole === "CAPTAIN" || m.role === "CAPTAIN"),
      ) ?? false;

    return toMatchChallengeSummary(
      record,
      summaryOf(record.challengerTeamId),
      summaryOf(record.opponentTeamId),
      computeChallengeAvailableActions(record, actorId, now, isOpponentCaptain),
    );
  });
}

/**
 * Lists inbox challenges (challenges received by the teams the actor belongs to).
 */
export async function listInboxChallenges(
  actorId: string,
  query: MatchChallengesQuery = { page: 1, pageSize: 20 },
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<PaginatedMatchChallenges> {
  await expireDueChallenges(now, tx);

  const myTeams = await teamsService.getMyTeams(actorId);
  const myTeamIds = myTeams.map((t) => t.id);

  if (myTeamIds.length === 0) {
    return {
      items: [],
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
      total: 0,
    };
  }

  let targetTeamIds = myTeamIds;
  if (query.teamId) {
    if (!myTeamIds.includes(query.teamId)) {
      throw new HttpError(
        403,
        "You do not have access to this team's inbox",
        "FORBIDDEN",
      );
    }
    targetTeamIds = [query.teamId];
  }

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;

  const { items: records, total } = await repo.findInboxChallenges(
    {
      teamIds: targetTeamIds,
      status: query.status,
      page,
      pageSize,
    },
    tx,
  );

  if (records.length === 0) {
    return { items: [], page, pageSize, total };
  }

  return { items: await toChallengeSummaries(records, actorId, now, tx), page, pageSize, total };
}

/**
 * Lists outbox challenges (challenges sent by the teams the actor belongs to).
 */
export async function listOutboxChallenges(
  actorId: string,
  query: MatchChallengesQuery = { page: 1, pageSize: 20 },
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<PaginatedMatchChallenges> {
  await expireDueChallenges(now, tx);

  const myTeams = await teamsService.getMyTeams(actorId);
  const myTeamIds = myTeams.map((t) => t.id);

  if (myTeamIds.length === 0) {
    return {
      items: [],
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
      total: 0,
    };
  }

  let targetTeamIds = myTeamIds;
  if (query.teamId) {
    if (!myTeamIds.includes(query.teamId)) {
      throw new HttpError(
        403,
        "You do not have access to this team's outbox",
        "FORBIDDEN",
      );
    }
    targetTeamIds = [query.teamId];
  }

  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;

  const { items: records, total } = await repo.findOutboxChallenges(
    {
      teamIds: targetTeamIds,
      status: query.status,
      page,
      pageSize,
    },
    tx,
  );

  if (records.length === 0) {
    return { items: [], page, pageSize, total };
  }

  return { items: await toChallengeSummaries(records, actorId, now, tx), page, pageSize, total };
}

/**
 * Loads a challenge by id directly from persistence.
 */
export async function getChallengeById(
  challengeId: string,
  tx?: RepositoryContext,
): Promise<MatchChallengeRecord | null> {
  return repo.findChallengeById(challengeId, tx);
}

/**
 * Loads and locks a challenge by id within a transaction for booking validation,
 * sharing locks with competing updates (such as cancelChallenge).
 */
export async function getChallengeForBooking(
  challengeId: string,
  tx?: RepositoryContext,
): Promise<MatchChallengeRecord | null> {
  if (tx) {
    return repo.lockChallengeById(challengeId, tx);
  }
  return repo.findChallengeById(challengeId, tx);
}

export interface CaptainChallengeAction {
  kind: "answer" | "book";
  challengeId: string;
  teamId: string;
  teamName: string;
  opponentTeamId: string;
  opponentTeamName: string;
  deadline: Date;
  /** When the action became due: the challenge's creation, or its acceptance. */
  createdAt: Date;
}

/**
 * A Captain's challenge actions, before each one's deadline:
 * - "answer": a PENDING challenge sent to a Team the viewer captains;
 * - "book": an ACCEPTED challenge the viewer organizes. The bookings module
 *   decides from its latest Booking whether it still needs a Pitch.
 */
export async function getCaptainChallengeActions(
  userId: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<CaptainChallengeAction[]> {
  const myTeams = await teamsService.getMyTeams(userId);
  const captainOf = await Promise.all(
    myTeams.map(async (t) => ((await teamsService.isTeamCaptain(t.id, userId, tx)) ? t.id : null)),
  );
  const answerTeamIds = captainOf.filter((id): id is string => id !== null);

  const challenges = await repo.findCaptainActionChallenges(
    { answerTeamIds, organizerUserId: userId, now },
    tx,
  );
  return challenges.map((c) =>
    c.status === "PENDING"
      ? {
          kind: "answer" as const,
          challengeId: c.id,
          teamId: c.opponentTeam.id,
          teamName: c.opponentTeam.name,
          opponentTeamId: c.challengerTeam.id,
          opponentTeamName: c.challengerTeam.name,
          deadline: c.responseDeadline,
          createdAt: c.createdAt,
        }
      : {
          kind: "book" as const,
          challengeId: c.id,
          teamId: c.challengerTeam.id,
          teamName: c.challengerTeam.name,
          opponentTeamId: c.opponentTeam.id,
          opponentTeamName: c.opponentTeam.name,
          deadline: c.bookingDeadline ?? c.startAt,
          createdAt: c.respondedAt ?? c.createdAt,
        },
  );
}

// ---------------------------------------------------------------------------
// Reconciliation Service Functions (M13-T03)
// ---------------------------------------------------------------------------

export async function getActiveAvailabilityDeadlines(
  tx?: RepositoryContext,
): Promise<Array<{ resourceId: string; deadline: Date }>> {
  const items = await repo.findActiveAvailabilitiesForReconciliation(tx);
  return items.map((item) => ({
    resourceId: item.id,
    deadline: item.expiresAt < item.endAt ? item.expiresAt : item.endAt,
  }));
}

export async function getActiveChallengeDeadlines(
  tx?: RepositoryContext,
): Promise<Array<{ resourceId: string; deadline: Date }>> {
  const items = await repo.findActiveChallengesForReconciliation(tx);
  return items.map((item) => ({
    resourceId: item.id,
    deadline:
      item.status === "ACCEPTED" && item.bookingDeadline
        ? item.bookingDeadline
        : item.responseDeadline,
  }));
}

export async function getActiveChallengeReminders(
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<Array<{ resourceId: string; deadline: Date }>> {
  const items = await repo.findActiveChallengesForReconciliation(tx);
  return pendingReminders(
    items.flatMap((item) => {
      const action = challengeAction(item);
      return action ? [{ resourceId: item.id, ...action }] : [];
    }),
    now,
  );
}

// ---------------------------------------------------------------------------
// A deleted account (Spec 20)
// ---------------------------------------------------------------------------

/**
 * Erases the messages a Player wrote and the places they searched from, which may be near their
 * home: every origin becomes its city's centre. Call it before `handOverMatchmaking`, after which
 * the rows are the new Captain's.
 */
export async function eraseMatchmakingTraces(userId: string, tx: RepositoryContext): Promise<void> {
  for (const city of citySchema.options) {
    await repo.eraseWindows({ createdById: userId, city }, cityArea(city), tx);
    await repo.eraseChallenges({ organizerUserId: userId, city }, cityArea(city), tx);
  }
  for (const teamId of await repo.findTeamIdsOfWindowsWithoutCity(userId, tx)) {
    const { city } = await teamsService.getTeam(teamId);
    await repo.eraseWindows({ createdById: userId, city: null, teamId }, cityArea(city), tx);
  }
}

/** Makes a Team's windows and unfinished challenges the new Captain's. */
export async function handOverMatchmaking(
  { teamId, fromUserId, toUserId }: teamsService.CaptainHandover,
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  await repo.reassignWindows(teamId, fromUserId, toUserId, tx);
  await repo.reassignUnfinishedChallenges(teamId, fromUserId, toUserId, now, tx);
}

/**
 * Closes a Team that has no Player left: its open windows, its upcoming Bookings and the
 * challenges still to be played. A match under way goes on. The other Team hears once about
 * each match.
 */
export async function closeTeamWithoutPlayers(
  teamId: string,
  lastCaptainId: string,
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  // Same order as accepting a challenge: windows, then challenges, then Bookings.
  const open = await repo.listAvailabilityByTeams([teamId], { statuses: ["OPEN"] }, tx);
  for (const id of open.map((window) => window.id).sort()) {
    await repo.acquireAvailabilityLock(id, tx);
    await repo.cancelOpenWindow(id, now, tx);
  }
  const challenges = await repo.lockUnfinishedChallengesOfTeam(teamId, now, tx);
  const booked = await bookingsService.cancelUpcomingBookingsOfTeam(teamId, lastCaptainId, now, tx);
  const underWay = await bookingsService.getChallengeIdsWithBlockingBooking(
    challenges.map((challenge) => challenge.id),
    tx,
  );

  for (const challenge of challenges) {
    if (underWay.has(challenge.id)) continue;
    const received = challenge.opponentTeamId === teamId;
    const declined = received && challenge.status === "PENDING";
    await repo.updateChallenge(
      challenge.id,
      declined
        ? { status: "DECLINED", respondedAt: now }
        : { status: "CANCELLED", cancelledAt: now },
      tx,
    );
    if (booked.has(challenge.id)) continue; // told about the Booking
    const event = declined ? "declined" : "cancelled";
    await notificationsService.recordOutboxEvent(
      `challenge:${event}:${challenge.id}`,
      `challenge.${event}`,
      {
        challengeId: challenge.id,
        challengerTeamId: challenge.challengerTeamId,
        opponentTeamId: challenge.opponentTeamId,
        organizerUserId: challenge.organizerUserId,
        cancelledByTeamId: declined ? undefined : teamId,
      },
      tx,
    );
  }
}
