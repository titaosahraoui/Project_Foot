import {
  BOOKING_OUTCOME_REPORT_WINDOW_HOURS,
  MATCH_RESULT_SUBMISSION_WINDOW_HOURS,
  calculateOwnerResponseDeadline,
  cityArea,
  isLateCancellation,
  disputeBookingOutcomeSchema,
  reportBookingOutcomeSchema,
  type BookingTeamOutcome,
  type BookingOutcomeReport,
  type BookingTeamOutcomeType,
  type ReportBookingOutcomeInput,
  type AcceptedConditionComparison,
  type BlockingRange,
  type BookingDetailDto,
  type BookingDto,
  type CancelBookingInput,
  type ConfirmBookingInput,
  type CreateBookingInput,
  type DeclineBookingInput,
  type ListBookingsQuery,
  type PaginatedBookings,
  type TeamReliabilitySummary,
  type UpdateBookingPaymentStatusInput,
  type ViewerActionQueueItem,
  type ViewerActionQueueResponse,
  type OwnerActionsResponse,
  type OwnerBookingActionItem,
  type OwnerOutcomeActionItem,
  type OwnerScoreActionItem,
  type OwnerDisputeActionItem,
  type OwnerActionsCounts,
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
import * as matchesService from "../matches/matches.service";
import * as matchmakingService from "../matchmaking/matchmaking.service";
import * as pitchesService from "../pitches/pitches.service";
import * as teamsService from "../teams/teams.service";
import * as tournamentsService from "../tournaments/tournaments.service";
import * as usersService from "../users/users.service";
import * as notificationsService from "../notifications/notifications.service";
import { haversineKm } from "../matchmaking/recommendation-score";
import { assertBookingCompatible } from "./booking-compatibility";
import * as repo from "./bookings.repository";
import { findBlockingDirectBookings } from "./direct-bookings/direct-bookings.repository";
import { calculateReliability } from "./reliability";
import { assertOrdinaryBooking, assertTeamsFreeOfTournaments } from "./tournament-bookings/tournament-bookings.service";

const HOUR_MS = 60 * 60 * 1000;
const OUTCOME_REPORT_WINDOW_MS = BOOKING_OUTCOME_REPORT_WINDOW_HOURS * HOUR_MS;
const RESULT_SUBMISSION_WINDOW_MS = MATCH_RESULT_SUBMISSION_WINDOW_HOURS * HOUR_MS;

export * from "./booking-compatibility";
export { isBookingCollisionError } from "./bookings.repository";
export { findObstacles, readCalendar, type TakenTime } from "./direct-bookings/direct-booking-rules";
export * from "./direct-bookings/direct-bookings.service";
export * from "./insights/insights.service";
export * from "./weekly-bookings/weekly-bookings.service";
// By name: tournaments and Bookings call each other, and under `tsx` an `export *` in such a cycle can come up empty.
export {
  bookTournamentMatches,
  cancelTournamentBookings,
  findBookedTournamentMatch,
  getTournamentBookings,
  moveTournamentBooking,
  queueNoShows,
  recordTournamentMatchPlayed,
  recordTournamentNoShow,
  type ReportedNoShows,
  type TournamentMatchToBook,
} from "./tournament-bookings/tournament-bookings.service";

export function toBookingDto(booking: repo.BookingWithRelations | any): BookingDto {
  return {
    id: booking.id,
    pitchId: booking.pitchId,
    challengeId: booking.challengeId,
    organizerUserId: booking.organizerUserId,
    challengerTeamId: booking.challengerTeamId,
    opponentTeamId: booking.opponentTeamId,
    startAt: booking.startAt instanceof Date ? booking.startAt.toISOString() : booking.startAt,
    endAt: booking.endAt instanceof Date ? booking.endAt.toISOString() : booking.endAt,
    priceAmountMinor: booking.priceAmountMinor,
    currency: booking.currency as "DZD",
    gameOptionId: booking.gameOptionId ?? null,
    format: booking.format ?? null,
    durationMinutes: booking.durationMinutes ?? null,
    status: booking.status,
    paymentStatus: booking.paymentStatus,
    ownerResponseDeadline:
      booking.ownerResponseDeadline instanceof Date
        ? booking.ownerResponseDeadline.toISOString()
        : booking.ownerResponseDeadline,
    confirmedAt: booking.confirmedAt
      ? booking.confirmedAt instanceof Date
        ? booking.confirmedAt.toISOString()
        : booking.confirmedAt
      : null,
    declinedAt: booking.declinedAt
      ? booking.declinedAt instanceof Date
        ? booking.declinedAt.toISOString()
        : booking.declinedAt
      : null,
    cancelledAt: booking.cancelledAt
      ? booking.cancelledAt instanceof Date
        ? booking.cancelledAt.toISOString()
        : booking.cancelledAt
      : null,
    expiresAt: booking.expiresAt
      ? booking.expiresAt instanceof Date
        ? booking.expiresAt.toISOString()
        : booking.expiresAt
      : null,
    cancelledByUserId: booking.cancelledByUserId ?? null,
    responsibleTeamId: booking.responsibleTeamId ?? null,
    cancellationReason: booking.cancellationReason ?? null,
    isLateCancellation: Boolean(booking.isLateCancellation),
    createdAt:
      booking.createdAt instanceof Date
        ? booking.createdAt.toISOString()
        : booking.createdAt,
    updatedAt:
      booking.updatedAt instanceof Date
        ? booking.updatedAt.toISOString()
        : booking.updatedAt,
  };
}

export function toBookingDetailDto(
  booking: repo.BookingWithRelations,
  viewerUserId?: string,
  viewerOwnsPitch = false,
  now: Date = new Date(),
): BookingDetailDto {
  const base = toBookingDto(booking);
  const isOwner = viewerUserId && viewerOwnsPitch;
  const isOrganizer = viewerUserId && booking.organizerUserId === viewerUserId;
  const isChallengerCaptain =
    viewerUserId &&
    (booking.challengerTeam?.members?.some(
      (m) => m.userId === viewerUserId && m.role === "CAPTAIN" && m.status === "ACTIVE",
    ) ||
      booking.match?.homeCaptainId === viewerUserId);
  const isOpponentCaptain =
    viewerUserId &&
    (booking.opponentTeam?.members?.some(
      (m) => m.userId === viewerUserId && m.role === "CAPTAIN" && m.status === "ACTIVE",
    ) ||
      booking.match?.awayCaptainId === viewerUserId);
  const hasEnded = now.getTime() >= booking.endAt.getTime();
  const isRespondable =
    booking.status === "PENDING_OWNER_CONFIRMATION" &&
    now.getTime() < booking.ownerResponseDeadline.getTime();

  const challenge = booking.challenge;
  let comparison: AcceptedConditionComparison | undefined;
  if (challenge && booking.pitch) {
    const agreedArea = cityArea(challenge.city);
    const pitchLat = booking.pitch.lat ?? null;
    const pitchLng = booking.pitch.lng ?? null;
    let distanceKm: number | null = null;
    let withinRadius = true;
    if (typeof pitchLat === "number" && typeof pitchLng === "number") {
      const pitch = { lat: pitchLat, lng: pitchLng };
      const exactKm = haversineKm(agreedArea, pitch);
      distanceKm = Math.round(exactKm * 10) / 10;
      // A challenge booked before it had a city was agreed around the challenger's own origin, and
      // its Pitch was checked then. Never measure from that origin: a Pitch Owner can move the Pitch.
      const agreedAroundOrigin =
        challenge.originLat !== agreedArea.lat || challenge.originLng !== agreedArea.lng;
      withinRadius = agreedAroundOrigin || exactKm <= challenge.radiusKm;
    }
    const bStart =
      booking.startAt instanceof Date
        ? booking.startAt.toISOString()
        : booking.startAt;
    const bEnd =
      booking.endAt instanceof Date
        ? booking.endAt.toISOString()
        : booking.endAt;
    const cStart =
      challenge.startAt instanceof Date
        ? challenge.startAt.toISOString()
        : challenge.startAt;
    const cEnd =
      challenge.endAt instanceof Date
        ? challenge.endAt.toISOString()
        : challenge.endAt;

    comparison = {
      agreedFormat: challenge.format,
      bookedFormat: booking.format ?? challenge.format,
      formatMatches: booking.format == null || challenge.format === booking.format,
      agreedWindowStartAt: cStart,
      agreedWindowEndAt: cEnd,
      bookingStartAt: bStart,
      bookingEndAt: bEnd,
      withinWindow:
        new Date(bStart).getTime() >= new Date(cStart).getTime() &&
        new Date(bEnd).getTime() <= new Date(cEnd).getTime(),
      agreedOriginLat: agreedArea.lat,
      agreedOriginLng: agreedArea.lng,
      agreedRadiusKm: challenge.radiusKm,
      pitchLat,
      pitchLng,
      pitchDistanceKm: distanceKm,
      withinRadius,
    };
  }

  const isTournament = Boolean(booking.tournamentMatchId);
  return {
    ...base,
    pitch: {
      id: booking.pitch.id,
      name: booking.pitch.name,
      address: booking.pitch.address,
      city: booking.pitch.city,
      surface: booking.pitch.surface,
      photos: booking.pitch.photos ?? [],
    },
    challengerTeam: {
      id: booking.challengerTeam.id,
      name: booking.challengerTeam.name,
      logoUrl: booking.challengerTeam.logoUrl,
    },
    opponentTeam: {
      id: booking.opponentTeam.id,
      name: booking.opponentTeam.name,
      logoUrl: booking.opponentTeam.logoUrl,
    },
    organizerUser: {
      id: booking.organizerUser.id,
      displayName: booking.organizerUser.displayName,
      email: booking.organizerUser.email,
    },
    matchId: booking.match?.id ?? null,
    viewerPermissions: {
      canConfirm: Boolean(isOwner && isRespondable),
      canDecline: Boolean(isOwner && isRespondable),
      canCancel: Boolean(
        (booking.status === "PENDING_OWNER_CONFIRMATION" && isOrganizer) ||
          (booking.status === "CONFIRMED" &&
            !isTournament &&
            !hasEnded &&
            (isOwner || isChallengerCaptain || isOpponentCaptain)),
      ),
      canSubmitScore: Boolean(
        isOwner && !isTournament && booking.status === "CONFIRMED" && booking.match && hasEnded,
      ),
      canReportOutcome: Boolean(
        isOwner &&
          !isTournament &&
          (booking.status === "CONFIRMED" ||
            booking.status === "CANCELLED_BY_OWNER" ||
            booking.status === "CANCELLED_BY_TEAM"),
      ),
      canAcceptOutcome: Boolean(isChallengerCaptain || isOpponentCaptain),
      canDisputeOutcome: Boolean(isChallengerCaptain || isOpponentCaptain),
      canMarkPayment: Boolean(isOwner && !isTournament && booking.status === "CONFIRMED"),
    },
    acceptedConditions: comparison,
    comparison,
  };
}

export async function createBooking(
  actorId: string,
  input: CreateBookingInput,
  idempotencyKey?: string,
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<BookingDto> {
  const key = idempotencyKey?.trim();

  const scope = "bookings.create";
  const requestHash = hashIdempotencyRequest(input);

  // Check stored idempotency record outside transaction
  if (key) {
    const existingRecord = await readIdempotentResult(actorId, scope, key);
    if (existingRecord) {
      if (existingRecord.requestHash !== requestHash) {
        throw new HttpError(
          409,
          "Idempotency key was already used for a different request",
          "CONFLICT",
          { scope, key },
        );
      }
      return existingRecord.responseBody as BookingDto;
    }
  }

  const doCreate = async (): Promise<BookingDto> => {
    const execute = async (client: RepositoryContext): Promise<BookingDto> => {
      // Check stored idempotency inside transaction
      if (key) {
        const stored = await readIdempotentResult(actorId, scope, key, client);
        if (stored) {
          if (stored.requestHash !== requestHash) {
            throw new HttpError(
              409,
              "Idempotency key was already used for a different request",
              "CONFLICT",
              { scope, key },
            );
          }
          return stored.responseBody as BookingDto;
        }
      }

      // Expire due challenges in tx
      await matchmakingService.expireDueChallenges(now, client);

      // Load accepted challenge via matchmaking.service (locks row with FOR UPDATE)
      const challenge = await matchmakingService.getChallengeForBooking(
        input.challengeId,
        client,
      );

      if (!challenge) {
        throw new HttpError(404, "Challenge not found", "NOT_FOUND");
      }

      // Verify challenger captaincy via teams.service
      const isChallengerCaptain = await teamsService.isTeamCaptain(
        challenge.challengerTeamId,
        actorId,
        client,
      );

      const reqStart = new Date(input.startAt);
      if (Number.isNaN(reqStart.getTime())) {
        throw new HttpError(400, "Invalid startAt date format", "VALIDATION_ERROR");
      }

      // Before anything reads the Pitch's calendar: a Direct Booking or a Closure for the same time
      // waits here, or this waits for it (ADR 0011).
      const pitch = await pitchesService.lockPitch(input.pitchId, client);
      const gameOption = await pitchesService.getBookableGameOption(
        pitch.id,
        input.gameOptionId,
        client,
      );
      const reqEnd = new Date(reqStart.getTime() + gameOption.durationMinutes * 60 * 1000);
      const slot = await pitchesService.findBookableSlot(pitch, gameOption, reqStart, now, client);

      // The area the challenge shows, which is also the one the app lists Pitches from.
      const agreedArea = cityArea(challenge.city);
      const compatibility = assertBookingCompatible({
        challenge: {
          status: challenge.status,
          bookingDeadline: challenge.bookingDeadline,
          organizerUserId: challenge.organizerUserId,
          challengerTeamId: challenge.challengerTeamId,
          format: challenge.format,
          startAt: challenge.startAt,
          endAt: challenge.endAt,
          originLat: agreedArea.lat,
          originLng: agreedArea.lng,
          radiusKm: challenge.radiusKm,
        },
        actorId,
        isChallengerCaptain,
        requestedStartAt: reqStart,
        requestedEndAt: reqEnd,
        pitch: { id: pitch.id, isActive: pitch.isActive, lat: pitch.lat, lng: pitch.lng },
        gameOption,
        availableSlots: slot ? [slot] : [],
        now,
      });

      await assertTeamsFreeOfTournaments(
        [challenge.challengerTeamId, challenge.opponentTeamId],
        { startAt: reqStart, endAt: reqEnd },
        client,
      );

      // Check active booking for challenge in client
      const activeInTx = await repo.findActiveBookingByChallengeId(challenge.id, client);
      if (activeInTx) {
        throw new HttpError(
          409,
          "An active booking request already exists for this challenge",
          "STATE_CONFLICT",
        );
      }

      // Check competing pitch blocks in tx via pitches.service
      const hasConflictingBlock = await pitchesService.hasConflictingPitchBlock(
        input.pitchId,
        reqStart,
        reqEnd,
        client,
      );
      if (hasConflictingBlock) {
        throw new HttpError(
          409,
          "Selected slot is no longer available in pitch inventory or is blocked",
          "INVENTORY_CONFLICT",
        );
      }

      // Check competing pitch bookings in tx via bookings.repository
      const conflictingBooking = await repo.findConflictingBooking(
        input.pitchId,
        reqStart,
        reqEnd,
        client,
      );
      if (conflictingBooking) {
        throw new HttpError(
          409,
          "The requested time slot overlaps with an existing booking on this pitch",
          "INVENTORY_CONFLICT",
        );
      }

      // Calculate owner deadline: earlier of 24h after booking request or 2h before match start
      const ownerResponseDeadline = calculateOwnerResponseDeadline(now, reqStart);

      const created = await repo.createBooking(
        {
          pitchId: pitch.id,
          challengeId: challenge.id,
          organizerUserId: actorId,
          challengerTeamId: challenge.challengerTeamId,
          opponentTeamId: challenge.opponentTeamId,
          startAt: reqStart,
          endAt: reqEnd,
          priceAmountMinor: compatibility.priceAmountMinor,
          currency: compatibility.currency as "DZD",
          gameOptionId: gameOption.id,
          format: gameOption.format,
          durationMinutes: gameOption.durationMinutes,
          status: "PENDING_OWNER_CONFIRMATION",
          paymentStatus: "UNPAID",
          ownerResponseDeadline,
        },
        client,
      );

      await notificationsService.recordOutboxEvent(
        `booking:requested:${created.id}`,
        "booking.requested",
        {
          bookingId: created.id,
          pitchId: pitch.id,
          pitchOwnerId: pitch.ownerId,
          pitchName: pitch.name,
          challengerCaptainId: actorId,
          challengerTeamId: challenge.challengerTeamId,
          opponentTeamId: challenge.opponentTeamId,
        },
        client,
      );

      const bookingDto = toBookingDto(created);

      if (key) {
        await storeIdempotentResult(
          {
            actorId,
            scope,
            key,
            requestHash,
            resourceType: "Booking",
            resourceId: created.id,
            responseStatus: 201,
            responseBody: bookingDto,
            expiresAt: ownerResponseDeadline,
          },
          client,
        );
      }

      return bookingDto;
    };

    try {
      if (tx) {
        return await execute(tx);
      }
      return await withTransaction(execute);
    } catch (err: any) {
      if (err?.code === "INVENTORY_CONFLICT" || err?.message?.includes("bookings_pitch_time_exclusion")) {
        metrics.incrementCounter("booking_conflict");
        logLifecycleTransition({
          actorId,
          pitchId: input.pitchId,
          transition: "booking.conflict",
          idempotencyKey: key,
        });
      }
      // Conflict recovery for concurrent requests sharing the same key
      if (key) {
        const recovered = await readIdempotentResult(actorId, scope, key);
        if (recovered) {
          if (recovered.requestHash === requestHash) {
            return recovered.responseBody as BookingDto;
          }
          throw new HttpError(
            409,
            "Idempotency key was already used for a different request",
            "CONFLICT",
            { scope, key },
          );
        }
      }
      throw err;
    }
  };

  const result = await doCreate();

  if (result) {
    logLifecycleTransition({
      actorId,
      pitchId: result.pitchId,
      bookingId: result.id,
      transition: "booking.request",
      previousState: null,
      nextState: result.status,
      idempotencyKey: key,
    });
  }

  if (result?.ownerResponseDeadline) {
    const remindAt = reminderTime(
      requestAction({
        createdAt: new Date(result.createdAt),
        ownerResponseDeadline: new Date(result.ownerResponseDeadline),
      }),
    );
    await Promise.all([
      tryEnqueueLifecycleJob("booking-expiry", result.id, result.ownerResponseDeadline),
      remindAt && tryEnqueueLifecycleJob("booking-request-reminder", result.id, remindAt),
    ]);
  }

  return result;
}

export async function getBookingById(
  id: string,
  viewerUserId?: string,
): Promise<BookingDetailDto> {
  const booking = await repo.findBookingById(id);
  if (!booking) {
    throw new HttpError(404, "Booking not found", "NOT_FOUND");
  }
  const viewerOwnsPitch =
    !!viewerUserId && (await pitchesService.isPitchOwner(booking.pitchId, viewerUserId));
  if (!viewerUserId || !repo.isUserRelatedToBooking(booking, viewerUserId, viewerOwnsPitch)) {
    throw new HttpError(
      403,
      "You do not have permission to view this booking",
      "FORBIDDEN",
    );
  }
  const outcomeReport = await repo.findOutcomeReportByBookingId(id);
  const dto = toBookingDetailDto(booking, viewerUserId, viewerOwnsPitch);
  if (outcomeReport) {
    dto.outcomeReport = toBookingOutcomeReportDto(outcomeReport);
  }
  return dto;
}

/** Every time taken on the Pitches: by Blocking Bookings, booked Direct Bookings and tournament matches. */
async function findBlockingRanges(
  filter: { pitchIds: string[]; from: Date; to: Date },
  tx?: RepositoryContext,
): Promise<Array<BlockingRange & { pitchId: string }>> {
  const [bookings, directBookings, tournamentMatches] = await Promise.all([
    repo.findBlockingBookingRanges(filter, tx),
    findBlockingDirectBookings(filter, tx),
    tournamentsService.findHeldTimes(filter, tx),
  ]);
  return [...bookings, ...directBookings, ...tournamentMatches].map(({ pitchId, startAt, endAt }) => ({
    pitchId,
    startAt,
    endAt,
  }));
}

export async function getBlockingBookingRangesForPitch(
  pitchId: string,
  from: Date,
  to: Date,
  tx?: RepositoryContext,
): Promise<BlockingRange[]> {
  const items = await findBlockingRanges({ pitchIds: [pitchId], from, to }, tx);
  return items.map(({ startAt, endAt }) => ({ startAt, endAt }));
}

export async function getBlockingBookingsForPitch(
  pitchId: string,
  from: Date,
  to: Date,
  tx?: RepositoryContext,
): Promise<BookingDto[]> {
  const items = await repo.findBlockingBookings({ pitchId, from, to }, tx);
  return items.map(toBookingDto);
}

export async function getBlockingBookingRangesForPitches(
  pitchIds: string[],
  from: Date,
  to: Date,
): Promise<Map<string, BlockingRange[]>> {
  const items = await findBlockingRanges({ pitchIds, from, to });
  const map = new Map<string, BlockingRange[]>();
  for (const id of pitchIds) {
    map.set(id, []);
  }
  for (const item of items) {
    const list = map.get(item.pitchId) ?? [];
    list.push({ startAt: item.startAt, endAt: item.endAt });
    map.set(item.pitchId, list);
  }
  return map;
}

export async function listBookings(
  query: ListBookingsQuery,
  viewerUserId?: string,
): Promise<PaginatedBookings> {
  const page = query.page ?? 1;
  const pageSize = query.limit ?? query.pageSize ?? 20;
  const skip = (page - 1) * pageSize;

  if (!viewerUserId) {
    return {
      items: [],
      total: 0,
      page,
      pageSize,
    };
  }

  const ownedPitchIds = await pitchesService.getOwnedPitchIds(viewerUserId);
  const { items, total } = await repo.findBookings({
    ownedPitchIds,
    role: query.role,
    status: query.status,
    pitchId: query.pitchId,
    challengeId: query.challengeId,
    teamId: query.teamId,
    from: query.from ? new Date(query.from) : undefined,
    to: query.to ? new Date(query.to) : undefined,
    userId: viewerUserId,
    skip,
    take: pageSize,
  });

  return {
    items: items.map((b) =>
      toBookingDetailDto(b, viewerUserId, ownedPitchIds.includes(b.pitchId)),
    ),
    total,
    page,
    pageSize,
  };
}

const isCancelledBy = (actorId: string) => (b: repo.BookingWithRelations) =>
  (b.status === "CANCELLED_BY_TEAM" || b.status === "CANCELLED_BY_OWNER") &&
  b.cancelledByUserId === actorId;

/**
 * Called when a conditional status change matched nothing: another actor won the race.
 * Returns the Booking if it already holds the result we wanted, otherwise 409 naming its current status.
 */
async function resolveLostTransition(
  bookingId: string,
  verb: string,
  alreadyDone: (b: repo.BookingWithRelations) => boolean,
  tx: RepositoryContext,
): Promise<BookingDto> {
  const current = await repo.findBookingById(bookingId, tx);
  if (!current) throw new HttpError(404, "Booking not found", "NOT_FOUND");
  if (alreadyDone(current)) return toBookingDto(current);
  throw new HttpError(
    409,
    `Cannot ${verb} booking with status ${current.status}`,
    "STATE_CONFLICT",
  );
}



/**
 * Confirms a pending booking.
 * Only the owning PITCH_OWNER acts before response deadline.
 * Atomically transitions status to CONFIRMED and schedules match in the same transaction.
 * Match failure rolls back confirmation.
 * Repeated confirmation is idempotent. Conflicting state throws 409.
 */
export async function confirmBooking(
  ownerId: string,
  bookingId: string,
  now: Date = new Date(),
  _input?: ConfirmBookingInput,
): Promise<BookingDto> {
  const existing = await repo.findBookingById(bookingId);
  if (!existing) {
    throw new HttpError(404, "Booking not found", "NOT_FOUND");
  }

  // Only the owning PITCH_OWNER acts
  if (!(await pitchesService.isPitchOwner(existing.pitchId, ownerId))) {
    throw new HttpError(
      403,
      "Only the pitch owner can confirm this booking",
      "FORBIDDEN",
    );
  }

  // Repeated same decision is idempotent
  if (existing.status === "CONFIRMED") {
    return toBookingDto(existing);
  }

  // Opposite / stale decision returns 409 STATE_CONFLICT
  if (existing.status !== "PENDING_OWNER_CONFIRMATION") {
    throw new HttpError(
      409,
      `Cannot confirm booking with status ${existing.status}`,
      "STATE_CONFLICT",
    );
  }

  // Act before response deadline
  if (now.getTime() >= existing.ownerResponseDeadline.getTime()) {
    throw new HttpError(
      409,
      "Owner response deadline has expired",
      "STATE_CONFLICT",
    );
  }

  const result = await withTransaction(async (tx) => {
    const fresh = await repo.findBookingById(bookingId, tx);
    if (!fresh) {
      throw new HttpError(404, "Booking not found", "NOT_FOUND");
    }
    if (fresh.status === "CONFIRMED") {
      return toBookingDto(fresh);
    }
    if (fresh.status !== "PENDING_OWNER_CONFIRMATION") {
      throw new HttpError(
        409,
        `Cannot confirm booking with status ${fresh.status}`,
        "STATE_CONFLICT",
      );
    }
    if (now.getTime() >= fresh.ownerResponseDeadline.getTime()) {
      throw new HttpError(
        409,
        "Owner response deadline has expired",
        "STATE_CONFLICT",
      );
    }

    // The draw can come between the request and this answer. A match being moved waits for this one.
    const teamIds = [fresh.challengerTeamId, fresh.opponentTeamId];
    await teamsService.lockTeams(teamIds, tx);
    await assertTeamsFreeOfTournaments(teamIds, fresh, tx);

    const applied = await repo.updateBookingIfStatus(
      bookingId,
      "PENDING_OWNER_CONFIRMATION",
      { status: "CONFIRMED", confirmedAt: now },
      tx,
    );
    if (!applied) {
      return resolveLostTransition(
        bookingId,
        "confirm",
        (b) => b.status === "CONFIRMED",
        tx,
      );
    }

    // Call matches.service.scheduleFromConfirmedBooking in the same transaction
    await matchesService.scheduleFromConfirmedBooking(
      {
        bookingId: fresh.id,
        homeTeamId: fresh.challengerTeamId,
        awayTeamId: fresh.opponentTeamId,
        pitchOwnerId: fresh.pitch.ownerId,
        startAt: fresh.startAt,
        endAt: fresh.endAt,
        format: fresh.challenge!.format,
      },
      tx,
    );

    await notificationsService.recordOutboxEvent(
      `booking:confirmed:${fresh.id}`,
      "booking.confirmed",
      {
        bookingId: fresh.id,
        pitchId: fresh.pitchId,
        pitchName: fresh.pitch.name,
        challengerCaptainId: fresh.organizerUserId,
        challengerTeamId: fresh.challengerTeamId,
        opponentTeamId: fresh.opponentTeamId,
      },
      tx,
    );

    const reloaded = await repo.findBookingById(bookingId, tx);
    return toBookingDto(reloaded ?? fresh);
  });

  metrics.incrementCounter("booking_confirmation");
  logLifecycleTransition({
    actorId: ownerId,
    pitchId: result.pitchId,
    bookingId: result.id,
    transition: "booking.confirm",
    previousState: "PENDING_OWNER_CONFIRMATION",
    nextState: "CONFIRMED",
  });

  return result;
}

/**
 * Declines a pending booking.
 * Only the owning PITCH_OWNER acts before response deadline.
 * Releases inventory and leaves challenge ACCEPTED until booking deadline.
 * Repeated decline is idempotent. Conflicting state throws 409.
 */
export async function declineBooking(
  ownerId: string,
  bookingId: string,
  now: Date = new Date(),
  input?: DeclineBookingInput,
): Promise<BookingDto> {
  const existing = await repo.findBookingById(bookingId);
  if (!existing) {
    throw new HttpError(404, "Booking not found", "NOT_FOUND");
  }

  // Only the owning PITCH_OWNER acts
  if (!(await pitchesService.isPitchOwner(existing.pitchId, ownerId))) {
    throw new HttpError(
      403,
      "Only the pitch owner can decline this booking",
      "FORBIDDEN",
    );
  }

  // Repeated same decision is idempotent
  if (existing.status === "DECLINED") {
    return toBookingDto(existing);
  }

  // Opposite / stale decision returns 409 STATE_CONFLICT
  if (existing.status !== "PENDING_OWNER_CONFIRMATION") {
    throw new HttpError(
      409,
      `Cannot decline booking with status ${existing.status}`,
      "STATE_CONFLICT",
    );
  }

  // Act before response deadline
  if (now.getTime() >= existing.ownerResponseDeadline.getTime()) {
    throw new HttpError(
      409,
      "Owner response deadline has expired",
      "STATE_CONFLICT",
    );
  }

  const result = await withTransaction(async (tx) => {
    const fresh = await repo.findBookingById(bookingId, tx);
    if (!fresh) {
      throw new HttpError(404, "Booking not found", "NOT_FOUND");
    }
    if (fresh.status === "DECLINED") {
      return toBookingDto(fresh);
    }
    if (fresh.status !== "PENDING_OWNER_CONFIRMATION") {
      throw new HttpError(
        409,
        `Cannot decline booking with status ${fresh.status}`,
        "STATE_CONFLICT",
      );
    }
    if (now.getTime() >= fresh.ownerResponseDeadline.getTime()) {
      throw new HttpError(
        409,
        "Owner response deadline has expired",
        "STATE_CONFLICT",
      );
    }

    const applied = await repo.updateBookingIfStatus(
      bookingId,
      "PENDING_OWNER_CONFIRMATION",
      {
        status: "DECLINED",
        declinedAt: now,
        cancellationReason: input?.reason ?? null,
      },
      tx,
    );
    if (!applied) {
      return resolveLostTransition(
        bookingId,
        "decline",
        (b) => b.status === "DECLINED",
        tx,
      );
    }

    await notificationsService.recordOutboxEvent(
      `booking:declined:${fresh.id}`,
      "booking.declined",
      {
        bookingId: fresh.id,
        pitchId: fresh.pitchId,
        pitchName: fresh.pitch.name,
        challengerCaptainId: fresh.organizerUserId,
        challengerTeamId: fresh.challengerTeamId,
        opponentTeamId: fresh.opponentTeamId,
      },
      tx,
    );

    const reloaded = await repo.findBookingById(bookingId, tx);
    return toBookingDto(reloaded ?? fresh);
  });

  return result;
}

/**
 * Sets payment status on a confirmed booking (Milestone 3.3 / Issue #31).
 * Only the owning PITCH_OWNER can mark payment.
 * Refused on pending, declined, expired, and cancelled bookings (409 STATE_CONFLICT).
 * Setting the same value again is idempotent and returns the booking.
 * Works before and after the match.
 * Payment status never affects reliability, outcomes, or results.
 */
export async function updateBookingPaymentStatus(
  ownerId: string,
  bookingId: string,
  input: UpdateBookingPaymentStatusInput,
): Promise<BookingDto> {
  const existing = await repo.findBookingById(bookingId);
  if (!existing) {
    throw new HttpError(404, "Booking not found", "NOT_FOUND");
  }

  // Only the owning PITCH_OWNER can mark payment
  if (!(await pitchesService.isPitchOwner(existing.pitchId, ownerId))) {
    throw new HttpError(
      403,
      "Only the pitch owner can mark payment for this booking",
      "FORBIDDEN",
    );
  }
  assertOrdinaryBooking(existing, "Its Teams pay the Entry Fee, not this Booking.");

  // Refused on non-confirmed bookings
  if (existing.status !== "CONFIRMED") {
    throw new HttpError(
      409,
      `Cannot set payment status on booking with status ${existing.status}`,
      "STATE_CONFLICT",
    );
  }

  // Setting the same value again does nothing (idempotent)
  if (existing.paymentStatus === input.paymentStatus) {
    return toBookingDto(existing);
  }

  const updated = await repo.updateBooking(bookingId, {
    paymentStatus: input.paymentStatus,
  });

  return toBookingDto({ ...existing, ...updated });
}

/**
 * Writes a cancellation, cancels the match of a confirmed Booking and tells the others.
 * False when the Booking changed meanwhile, and nothing was written.
 */
async function applyCancellation(
  booking: repo.BookingWithRelations,
  data: {
    status: "CANCELLED_BY_OWNER" | "CANCELLED_BY_TEAM";
    cancelledAt: Date;
    cancelledByUserId: string;
    responsibleTeamId: string | null;
    cancellationReason: string | null;
    isLateCancellation: boolean;
  },
  tx: RepositoryContext,
): Promise<boolean> {
  if (!(await repo.updateBookingIfStatus(booking.id, booking.status, data, tx))) return false;
  if (booking.status === "CONFIRMED") {
    await matchesService.cancelMatchByBookingId(booking.id, data, tx);
  }
  await notificationsService.recordOutboxEvent(
    `booking:cancelled:${booking.id}`,
    "booking.cancelled",
    {
      bookingId: booking.id,
      pitchId: booking.pitchId,
      pitchName: booking.pitch.name,
      cancelledByRole: data.status === "CANCELLED_BY_OWNER" ? "OWNER" : "TEAM",
      responsibleTeamId: data.responsibleTeamId,
      pitchOwnerId: booking.pitch.ownerId,
      challengerCaptainId: booking.organizerUserId,
      challengerTeamId: booking.challengerTeamId,
      opponentTeamId: booking.opponentTeamId,
      isTournamentMatch: Boolean(booking.tournamentMatchId),
    },
    tx,
  );
  return true;
}

/**
 * Cancels every Booking a Team hasn't started playing, because its last Player deleted their
 * account. A late cancellation counts against the Team as always. Returns the challenges booked.
 */
export async function cancelUpcomingBookingsOfTeam(
  teamId: string,
  actorId: string,
  now: Date,
  tx: RepositoryContext,
): Promise<Set<string>> {
  const challengeIds = new Set<string>();
  for (const id of await repo.lockUnfinishedBookingsOfTeam(teamId, now, tx)) {
    const booking = await repo.findBookingById(id, tx);
    if (!booking || booking.startAt <= now) continue;
    await applyCancellation(
      booking,
      {
        status: "CANCELLED_BY_TEAM",
        cancelledAt: now,
        cancelledByUserId: actorId,
        responsibleTeamId: teamId,
        cancellationReason: null,
        // The Team's withdrawal from the tournament counts instead, once for all its matches.
        isLateCancellation: !booking.tournamentMatchId && isLateCancellation(booking.startAt, now),
      },
      tx,
    );
    if (booking.challengeId) challengeIds.add(booking.challengeId);
  }
  return challengeIds;
}

/** Makes a Team's unfinished Bookings the new Captain's, and their matches with them. */
export async function handOverBookings(
  handover: teamsService.CaptainHandover,
  now: Date,
  tx: RepositoryContext,
): Promise<void> {
  const { teamId, fromUserId, toUserId } = handover;
  await repo.lockUnfinishedBookingsOfTeam(teamId, now, tx);
  await repo.reassignUnfinishedBookings(teamId, fromUserId, toUserId, tx);
  await matchesService.handOverMatches(handover, tx);
}

/** Erases what a Player wrote about Bookings, except the reason of a dispute still open. */
export function eraseBookingTexts(userId: string, tx: RepositoryContext): Promise<void> {
  return repo.eraseBookingTexts(userId, usersService.ERASED_TEXT, tx);
}

/**
 * Cancels a booking before or after confirmation.
 * Before confirmation: Only organizer cancels.
 * After confirmation: Designated captain (challenger or opponent) or pitch owner cancels.
 * In the same transaction: sets status, cancels Match if present, releases inventory.
 * Early vs late (< 6h) classification applies to team cancellations.
 * Repeated cancellation by same actor is idempotent. Conflicting actor throws 409.
 */
export async function cancelBooking(
  actorId: string,
  bookingId: string,
  input?: CancelBookingInput,
  now: Date = new Date(),
): Promise<BookingDto> {
  const booking = await repo.findBookingById(bookingId);
  if (!booking) {
    throw new HttpError(404, "Booking not found", "NOT_FOUND");
  }

  // Repeated same cancellation is idempotent; a different actor after cancellation conflicts
  if (
    booking.status === "CANCELLED_BY_TEAM" ||
    booking.status === "CANCELLED_BY_OWNER"
  ) {
    if (booking.cancelledByUserId === actorId) {
      return toBookingDto(booking);
    }
    throw new HttpError(
      409,
      "Booking has already been cancelled",
      "STATE_CONFLICT",
    );
  }

  // If in DECLINED or EXPIRED state, cannot cancel
  if (booking.status === "DECLINED" || booking.status === "EXPIRED") {
    throw new HttpError(
      409,
      `Cannot cancel booking with status ${booking.status}`,
      "STATE_CONFLICT",
    );
  }

  // Before confirmation, only the organizer cancels
  if (booking.status === "PENDING_OWNER_CONFIRMATION") {
    if (booking.organizerUserId !== actorId) {
      throw new HttpError(
        403,
        "Only the organizer can cancel a pending booking request",
        "FORBIDDEN",
      );
    }

    const isLate = isLateCancellation(booking.startAt, now);

    return withTransaction(async (tx) => {
      const fresh = await repo.findBookingById(bookingId, tx);
      if (!fresh) {
        throw new HttpError(404, "Booking not found", "NOT_FOUND");
      }
      if (
        fresh.status === "CANCELLED_BY_TEAM" ||
        fresh.status === "CANCELLED_BY_OWNER"
      ) {
        if (fresh.cancelledByUserId === actorId) return toBookingDto(fresh);
        throw new HttpError(409, "Booking has already been cancelled", "STATE_CONFLICT");
      }
      if (fresh.status !== "PENDING_OWNER_CONFIRMATION") {
        throw new HttpError(409, `Cannot cancel booking with status ${fresh.status}`, "STATE_CONFLICT");
      }

      const applied = await applyCancellation(
        fresh,
        {
          status: "CANCELLED_BY_TEAM",
          cancelledAt: now,
          cancelledByUserId: actorId,
          responsibleTeamId: fresh.challengerTeamId,
          cancellationReason: input?.reason ?? null,
          isLateCancellation: isLate,
        },
        tx,
      );
      if (!applied) {
        return resolveLostTransition(bookingId, "cancel", isCancelledBy(actorId), tx);
      }

      const reloaded = await repo.findBookingById(bookingId, tx);
      return toBookingDto(reloaded ?? fresh);
    });
  }

  // After confirmation and before match end
  if (booking.status === "CONFIRMED") {
    if (now.getTime() >= booking.endAt.getTime()) {
      throw new HttpError(
        409,
        "Cannot cancel a match that has already ended",
        "STATE_CONFLICT",
      );
    }

    const isOwner = await pitchesService.isPitchOwner(booking.pitchId, actorId);
    const isChallengerCaptain =
      booking.challengerTeam?.members?.some(
        (m) => m.userId === actorId && m.role === "CAPTAIN" && m.status === "ACTIVE",
      ) || booking.match?.homeCaptainId === actorId;
    const isOpponentCaptain =
      booking.opponentTeam?.members?.some(
        (m) => m.userId === actorId && m.role === "CAPTAIN" && m.status === "ACTIVE",
      ) || booking.match?.awayCaptainId === actorId;

    let targetStatus: "CANCELLED_BY_OWNER" | "CANCELLED_BY_TEAM";
    let responsibleTeamId: string | null = null;
    let isLate = false;

    if (isOwner) {
      if (!input?.reason || !input.reason.trim()) {
        throw new HttpError(
          400,
          "Owner cancellation requires a reason",
          "VALIDATION_ERROR",
        );
      }
      targetStatus = "CANCELLED_BY_OWNER";
      responsibleTeamId = null;
      isLate = false;
    } else if (isChallengerCaptain || isOpponentCaptain) {
      targetStatus = "CANCELLED_BY_TEAM";
      responsibleTeamId = isChallengerCaptain
        ? booking.challengerTeamId
        : booking.opponentTeamId;

      if (
        input?.responsibleTeamId &&
        input.responsibleTeamId !== responsibleTeamId
      ) {
        throw new HttpError(
          403,
          "Captains may only cancel for their own team",
          "FORBIDDEN",
        );
      }

      isLate = isLateCancellation(booking.startAt, now);
    } else {
      throw new HttpError(
        403,
        "You do not have permission to cancel this booking",
        "FORBIDDEN",
      );
    }
    assertOrdinaryBooking(booking, "It can't be cancelled on its own.");

    return withTransaction(async (tx) => {
      const fresh = await repo.findBookingById(bookingId, tx);
      if (!fresh) {
        throw new HttpError(404, "Booking not found", "NOT_FOUND");
      }
      if (
        fresh.status === "CANCELLED_BY_TEAM" ||
        fresh.status === "CANCELLED_BY_OWNER"
      ) {
        if (fresh.cancelledByUserId === actorId) return toBookingDto(fresh);
        throw new HttpError(409, "Booking has already been cancelled", "STATE_CONFLICT");
      }
      if (fresh.status !== "CONFIRMED") {
        throw new HttpError(409, `Cannot cancel booking with status ${fresh.status}`, "STATE_CONFLICT");
      }
      if (now.getTime() >= fresh.endAt.getTime()) {
        throw new HttpError(409, "Cannot cancel a match that has already ended", "STATE_CONFLICT");
      }

      const applied = await applyCancellation(
        fresh,
        {
          status: targetStatus,
          cancelledAt: now,
          cancelledByUserId: actorId,
          responsibleTeamId,
          cancellationReason: input?.reason ?? null,
          isLateCancellation: isLate,
        },
        tx,
      );
      if (!applied) {
        return resolveLostTransition(bookingId, "cancel", isCancelledBy(actorId), tx);
      }

      const reloaded = await repo.findBookingById(bookingId, tx);
      return toBookingDto(reloaded ?? fresh);
    });
  }

  throw new HttpError(
    409,
    `Cannot cancel booking with status ${booking.status}`,
    "STATE_CONFLICT",
  );
}

/**
 * Of the given challenges, the ids that have a Blocking Booking: one waiting
 * for the Pitch Owner or confirmed.
 */
export async function getChallengeIdsWithBlockingBooking(
  challengeIds: readonly string[],
  db?: RepositoryContext,
): Promise<Set<string>> {
  return new Set(await repo.findChallengeIdsWithBlockingBooking(challengeIds, db));
}

/** The Pitch Owner's answer to a Booking request. */
function requestAction(b: { createdAt: Date; ownerResponseDeadline: Date }): DueAction {
  return {
    from: b.createdAt,
    deadline: b.ownerResponseDeadline,
    hoursBefore: REMINDER_HOURS.answerBookingRequest,
  };
}

/** Reminds the Pitch Owner of a request they haven't answered. Does nothing unless it is due now. */
export async function sendBookingRequestReminder(
  bookingId: string,
  clock: () => Date = () => new Date(),
  tx?: RepositoryContext,
): Promise<{ sent: boolean }> {
  const execute = async (client: RepositoryContext) => {
    // Confirming, declining and cancelling all wait for this lock.
    await repo.lockBooking(bookingId, client);
    const now = clock(); // the deadline can pass while waiting for the lock
    const booking = await repo.findBookingById(bookingId, client);
    if (
      booking?.status !== "PENDING_OWNER_CONFIRMATION" ||
      !isReminderDue(requestAction(booking), now)
    ) {
      return { sent: false };
    }
    const sent = await notificationsService.sendReminder(
      `booking:request-reminder:${bookingId}`,
      {
        eventType: "booking.request_reminder",
        recipientUserId: booking.pitch.ownerId,
        deadline: booking.ownerResponseDeadline.toISOString(),
        bookingId,
        challengerTeamName: booking.challengerTeam.name,
        opponentTeamName: booking.opponentTeam.name,
        pitchName: booking.pitch.name,
      },
      now,
      client,
    );
    return { sent };
  };
  return tx ? execute(tx) : withTransaction(execute);
}

/**
 * Evaluates pending bookings past ownerResponseDeadline and marks them EXPIRED.
 */
export async function expireDueBookings(
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<{ count: number }> {
  const execute = async (client?: RepositoryContext) => {
    // Notify only rows this statement expired, never a Booking confirmed a moment earlier.
    const expired = await repo.expireDueBookings(now, client);
    for (const b of expired) {
      await notificationsService.recordOutboxEvent(
        {
          eventKey: `booking:expired:${b.id}`,
          eventType: "booking.expired",
          payload: {
            bookingId: b.id,
            pitchId: b.pitchId,
            challengerCaptainId: b.organizerUserId,
            challengerTeamId: b.challengerTeamId,
            opponentTeamId: b.opponentTeamId,
          },
          // Not when we noticed: after the worker was down, it is old news already.
          occurredAt: b.ownerResponseDeadline,
        },
        client,
      );
    }
    return { count: expired.length };
  };

  return execute(tx);
}

export function toBookingOutcomeReportDto(
  report: repo.BookingOutcomeReportWithRelations,
): BookingOutcomeReport {
  return {
    id: report.id,
    bookingId: report.bookingId,
    ownerId: report.ownerId,
    reportedAt:
      report.reportedAt instanceof Date ? report.reportedAt.toISOString() : String(report.reportedAt),
    notes: report.notes ?? null,
    createdAt:
      report.createdAt instanceof Date ? report.createdAt.toISOString() : String(report.createdAt),
    teamOutcomes: (report.teamOutcomes ?? []).map((to) => ({
      id: to.id,
      reportId: to.reportId,
      bookingId: to.bookingId,
      teamId: to.teamId,
      type: to.type,
      state: to.state,
      responseDeadline:
        to.responseDeadline instanceof Date ? to.responseDeadline.toISOString() : String(to.responseDeadline),
      finalizedAt: to.finalizedAt
        ? to.finalizedAt instanceof Date ? to.finalizedAt.toISOString() : String(to.finalizedAt)
        : null,
      createdAt:
        to.createdAt instanceof Date ? to.createdAt.toISOString() : String(to.createdAt),
      updatedAt:
        to.updatedAt instanceof Date ? to.updatedAt.toISOString() : String(to.updatedAt),
      dispute: to.dispute
        ? {
            id: to.dispute.id,
            teamOutcomeId: to.dispute.teamOutcomeId,
            captainId: to.dispute.captainId,
            reason: to.dispute.reason,
            status: to.dispute.status,
            createdAt:
              to.dispute.createdAt instanceof Date ? to.dispute.createdAt.toISOString() : String(to.dispute.createdAt),
            resolvedAt: to.dispute.resolvedAt
              ? to.dispute.resolvedAt instanceof Date ? to.dispute.resolvedAt.toISOString() : String(to.dispute.resolvedAt)
              : null,
            resolvedById: to.dispute.resolvedById ?? null,
            resolutionNotes: to.dispute.resolutionNotes ?? null,
          }
        : null,
    })),
  };
}

/**
 * Reports booking outcomes for teams after match completion or cancellation.
 * Only the pitch owner may report, once, within 24 hours after scheduled end.
 *
 * Requirements:
 * - Only the pitch owner may report.
 * - Scheduled end <= now <= scheduled end + 24 hours.
 * - CONFIRMED played match: one outcome for each team using COMPLETED or NO_SHOW.
 * - CANCELLED_BY_OWNER: both outcomes must be EXCLUDED_OWNER_CANCELLATION.
 * - Late CANCELLED_BY_TEAM: LATE_CANCELLATION for responsible team and COMPLETED for other team.
 * - Early team cancellation creates no reputation report (409 STATE_CONFLICT).
 * - Response deadline: reportedAt + 24 hours.
 * - Idempotent retry returns existing report; changed payload conflicts (409 STATE_CONFLICT).
 * - Does NOT update reliability yet.
 */
export async function reportBookingOutcome(
  ownerId: string,
  bookingId: string,
  input: ReportBookingOutcomeInput,
  now: Date = new Date(),
): Promise<BookingOutcomeReport> {
  const sanitizedInput = {
    ...input,
    notes: input.notes === null || input.notes === undefined || input.notes.trim() === "" ? undefined : input.notes.trim(),
  };
  const parsedInput = reportBookingOutcomeSchema.parse(sanitizedInput);

  const booking = await repo.findBookingById(bookingId);
  if (!booking) {
    throw new HttpError(404, "Booking not found", "NOT_FOUND");
  }

  // 1. Only the pitch owner may report
  if (!(await pitchesService.isPitchOwner(booking.pitchId, ownerId))) {
    throw new HttpError(
      403,
      "Only the pitch owner can report outcomes for this booking",
      "FORBIDDEN",
    );
  }

  assertOrdinaryBooking(booking, "Enter its score, or report a no-show, on the tournament.");

  // 2. Check for idempotent retry or conflict against existing report
  const existingReport = await repo.findOutcomeReportByBookingId(bookingId);
  if (existingReport) {
    if (existingReport.ownerId !== ownerId) {
      throw new HttpError(
        403,
        "Only the pitch owner can report outcomes for this booking",
        "FORBIDDEN",
      );
    }

    const existingNotes = existingReport.notes?.trim() || undefined;
    const inputNotes = parsedInput.notes;
    const notesMatch = existingNotes === inputNotes;

    const existingOutcomes = existingReport.teamOutcomes ?? [];
    const outcomesMatch =
      existingOutcomes.length === parsedInput.outcomes.length &&
      parsedInput.outcomes.every((inOutcome) => {
        const match = existingOutcomes.find((eo) => eo.teamId === inOutcome.teamId);
        return match && match.type === inOutcome.type;
      });

    if (notesMatch && outcomesMatch) {
      return toBookingOutcomeReportDto(existingReport);
    }

    throw new HttpError(
      409,
      "An outcome report with different data already exists for this booking",
      "STATE_CONFLICT",
    );
  }

  // 3. Timing: must be within 24 hours after scheduled end
  const scheduledEnd = booking.endAt;
  if (now.getTime() < scheduledEnd.getTime()) {
    throw new HttpError(
      409,
      "Outcome report cannot be submitted before scheduled booking end",
      "STATE_CONFLICT",
    );
  }

  const reportingDeadline = new Date(scheduledEnd.getTime() + OUTCOME_REPORT_WINDOW_MS);
  if (now.getTime() > reportingDeadline.getTime()) {
    throw new HttpError(
      409,
      "Outcome reporting window has closed",
      "STATE_CONFLICT",
    );
  }

  // 4. Validate outcomes match the two booking teams
  const challengerOutcome = parsedInput.outcomes.find((o) => o.teamId === booking.challengerTeamId);
  const opponentOutcome = parsedInput.outcomes.find((o) => o.teamId === booking.opponentTeamId);
  if (!challengerOutcome || !opponentOutcome) {
    throw new HttpError(
      422,
      "Report must include outcomes for both booking teams",
      "CONDITIONS_VIOLATION",
    );
  }

  // 5. Status-specific outcome validation
  if (booking.status === "CONFIRMED") {
    const validPlayedTypes: BookingTeamOutcomeType[] = ["COMPLETED", "NO_SHOW"];
    if (
      !validPlayedTypes.includes(challengerOutcome.type) ||
      !validPlayedTypes.includes(opponentOutcome.type)
    ) {
      throw new HttpError(
        422,
        "Outcomes for played confirmed bookings must be COMPLETED or NO_SHOW",
        "CONDITIONS_VIOLATION",
      );
    }
  } else if (booking.status === "CANCELLED_BY_OWNER") {
    if (
      challengerOutcome.type !== "EXCLUDED_OWNER_CANCELLATION" ||
      opponentOutcome.type !== "EXCLUDED_OWNER_CANCELLATION"
    ) {
      throw new HttpError(
        422,
        "Both team outcomes must be EXCLUDED_OWNER_CANCELLATION for owner cancelled bookings",
        "CONDITIONS_VIOLATION",
      );
    }
  } else if (booking.status === "CANCELLED_BY_TEAM") {
    if (!booking.isLateCancellation) {
      throw new HttpError(
        409,
        "Early team cancellations do not create reputation reports",
        "STATE_CONFLICT",
      );
    }

    const responsibleTeamId = booking.responsibleTeamId ?? booking.challengerTeamId;
    const responsibleOutcome = parsedInput.outcomes.find((o) => o.teamId === responsibleTeamId);
    const otherOutcome = parsedInput.outcomes.find((o) => o.teamId !== responsibleTeamId);

    if (
      !responsibleOutcome || responsibleOutcome.type !== "LATE_CANCELLATION" ||
      !otherOutcome || otherOutcome.type !== "COMPLETED"
    ) {
      throw new HttpError(
        422,
        "Late team cancellation requires LATE_CANCELLATION for responsible team and COMPLETED for other team",
        "CONDITIONS_VIOLATION",
      );
    }
  } else {
    throw new HttpError(
      409,
      `Cannot report outcome for booking with status ${booking.status}`,
      "STATE_CONFLICT",
    );
  }

  // 6. Atomically persist report and team outcomes
  const responseDeadline = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const report = await withTransaction(async (tx) => {
    const freshExisting = await repo.findOutcomeReportByBookingId(bookingId, tx);
    if (freshExisting) {
      const existingNotes = freshExisting.notes?.trim() || undefined;
      const inputNotes = parsedInput.notes;
      const notesMatch = existingNotes === inputNotes;

      const existingOutcomes = freshExisting.teamOutcomes ?? [];
      const outcomesMatch =
        existingOutcomes.length === parsedInput.outcomes.length &&
        parsedInput.outcomes.every((inOutcome) => {
          const match = existingOutcomes.find((eo) => eo.teamId === inOutcome.teamId);
          return match && match.type === inOutcome.type;
        });

      if (notesMatch && outcomesMatch) {
        return toBookingOutcomeReportDto(freshExisting);
      }

      throw new HttpError(
        409,
        "An outcome report with different data already exists for this booking",
        "STATE_CONFLICT",
      );
    }

    const created = await repo.createOutcomeReport(
      {
        bookingId: booking.id,
        ownerId,
        reportedAt: now,
        notes: parsedInput.notes ?? null,
        outcomes: parsedInput.outcomes.map((o) => ({
          teamId: o.teamId,
          type: o.type,
          responseDeadline,
        })),
      },
      tx,
    );

    if (created.teamOutcomes) {
      for (const to of created.teamOutcomes) {
        if (to.type === "NO_SHOW") {
          metrics.incrementCounter("no_show");
          logLifecycleTransition({
            actorId: ownerId,
            bookingId: booking.id,
            teamId: to.teamId,
            transition: "outcome.no_show",
            previousState: null,
            nextState: "NO_SHOW",
          });
        }
        await notificationsService.recordOutboxEvent(
          `outcome:reported:${to.id}`,
          "outcome.reported",
          {
            outcomeId: to.id,
            bookingId: booking.id,
            teamId: to.teamId,
            pitchOwnerId: ownerId,
            challengerTeamId: booking.challengerTeamId,
            opponentTeamId: booking.opponentTeamId,
          },
          tx,
        );
      }
    }

    return toBookingOutcomeReportDto(created);
  });

  if (report?.teamOutcomes) {
    for (const to of report.teamOutcomes) {
      await tryEnqueueLifecycleJob(
        "outcome-finalization",
        to.id,
        to.responseDeadline,
      );
    }
  }

  return report;
}

export function toBookingTeamOutcomeDto(
  to: repo.BookingTeamOutcomeWithRelations,
): BookingTeamOutcome {
  return {
    id: to.id,
    reportId: to.reportId,
    bookingId: to.bookingId,
    teamId: to.teamId,
    type: to.type,
    state: to.state,
    responseDeadline:
      to.responseDeadline instanceof Date
        ? to.responseDeadline.toISOString()
        : String(to.responseDeadline),
    finalizedAt: to.finalizedAt
      ? to.finalizedAt instanceof Date ? to.finalizedAt.toISOString() : String(to.finalizedAt)
      : null,
    createdAt:
      to.createdAt instanceof Date
        ? to.createdAt.toISOString()
        : String(to.createdAt),
    updatedAt:
      to.updatedAt instanceof Date
        ? to.updatedAt.toISOString()
        : String(to.updatedAt),
    dispute: to.dispute
      ? {
          id: to.dispute.id,
          teamOutcomeId: to.dispute.teamOutcomeId,
          captainId: to.dispute.captainId,
          reason: to.dispute.reason,
          status: to.dispute.status,
          createdAt:
            to.dispute.createdAt instanceof Date
              ? to.dispute.createdAt.toISOString()
              : String(to.dispute.createdAt),
          resolvedAt: to.dispute.resolvedAt
            ? to.dispute.resolvedAt instanceof Date ? to.dispute.resolvedAt.toISOString() : String(to.dispute.resolvedAt)
            : null,
          resolvedById: to.dispute.resolvedById ?? null,
          resolutionNotes: to.dispute.resolutionNotes ?? null,
        }
      : null,
  };
}

export function getDesignatedMatchCaptainId(
  outcome: repo.BookingTeamOutcomeWithRelations,
): string | null {
  const booking = outcome.booking;
  if (!booking) return null;

  // 1. If match snapshot exists, match participant / captain snapshot is immutable truth
  if (booking.match) {
    const participant = booking.match.participants?.find(
      (p) => p.teamId === outcome.teamId,
    );
    if (participant) return participant.captainId;

    if (booking.match.homeTeamId === outcome.teamId) {
      return booking.match.homeCaptainId;
    }
    if (booking.match.awayTeamId === outcome.teamId) {
      return booking.match.awayCaptainId;
    }
  }

  // 2. If no match snapshot (e.g. cancelled before confirmation)
  if (booking.challengerTeamId === outcome.teamId) {
    return booking.organizerUserId;
  }
  if (booking.opponentTeamId === outcome.teamId) {
    if (booking.challenge?.opponentAvailability?.createdById) {
      return booking.challenge.opponentAvailability.createdById;
    }
    const captainMember = booking.opponentTeam?.members?.find(
      (m) => m.role === "CAPTAIN" && m.status === "ACTIVE",
    );
    if (captainMember) return captainMember.userId;
  }

  return null;
}

export async function recomputeTeamReliability(
  teamId: string,
  tx?: RepositoryContext,
): Promise<void> {
  // One at a time for each Team, or two at once would each miss what the other has just written.
  if (tx) await repo.lockTeamReliability(teamId, tx);
  const outcomes = await repo.findTeamOutcomesByTeamId(teamId, tx);
  const mapped = outcomes
    .filter((o) => !o.excused)
    .map((o) => ({
      type: o.type,
      state: o.state,
      dispute: o.dispute ? { status: o.dispute.status } : null,
    }));
  // Leaving a tournament after its draw counts once, however many matches were left (Spec 26).
  const withdrawals = await tournamentsService.countLateWithdrawals(teamId, tx);
  const calc = calculateReliability([...mapped, ...Array<string>(withdrawals).fill("LATE_CANCELLATION")]);

  await repo.upsertTeamReliability(
    {
      teamId,
      completed: calc.completed,
      lateCancellations: calc.lateCancellations,
      noShows: calc.noShows,
      resolvedCount: calc.resolvedCount,
      earnedQuarterPoints: calc.earnedQuarterPoints,
      percentage: calc.percentage,
    },
    tx,
  );
}

/**
 * Accepts a reported outcome for a team.
 * Only the designated match captain for that team responds.
 * Atomically marks the outcome ACCEPTED, sets finalizedAt, and recomputes TeamReliability.
 * Idempotent retry returns existing outcome; conflicting/opposite transitions throw 409.
 */
export async function acceptTeamOutcome(
  captainId: string,
  teamOutcomeId: string,
  now: Date = new Date(),
): Promise<BookingTeamOutcome> {
  const outcome = await repo.findTeamOutcomeById(teamOutcomeId);
  if (!outcome) {
    throw new HttpError(404, "Team outcome not found", "NOT_FOUND");
  }

  const designatedCaptainId = getDesignatedMatchCaptainId(outcome);
  if (designatedCaptainId !== captainId) {
    throw new HttpError(
      403,
      "Only the designated match captain for this team can respond to the outcome",
      "FORBIDDEN",
    );
  }

  if (outcome.state === "ACCEPTED") {
    return toBookingTeamOutcomeDto(outcome);
  }
  if (outcome.state === "DISPUTED") {
    throw new HttpError(
      409,
      "Cannot accept an outcome that has already been disputed",
      "STATE_CONFLICT",
    );
  }
  if (outcome.state === "RESOLVED") {
    throw new HttpError(
      409,
      "Cannot accept an outcome that has already been resolved",
      "STATE_CONFLICT",
    );
  }
  if (now.getTime() > outcome.responseDeadline.getTime()) {
    throw new HttpError(
      409,
      "The response deadline for this outcome has expired",
      "STATE_CONFLICT",
    );
  }

  return withTransaction(async (tx) => {
    const fresh = await repo.findTeamOutcomeById(teamOutcomeId, tx);
    if (!fresh) {
      throw new HttpError(404, "Team outcome not found", "NOT_FOUND");
    }
    if (fresh.state === "ACCEPTED") {
      return toBookingTeamOutcomeDto(fresh);
    }
    if (fresh.state !== "PENDING_RESPONSE") {
      throw new HttpError(
        409,
        `Cannot accept outcome in ${fresh.state} state`,
        "STATE_CONFLICT",
      );
    }
    if (now.getTime() > fresh.responseDeadline.getTime()) {
      throw new HttpError(
        409,
        "The response deadline for this outcome has expired",
        "STATE_CONFLICT",
      );
    }

    const updated = await repo.updateTeamOutcome(
      teamOutcomeId,
      {
        state: "ACCEPTED",
        finalizedAt: now,
      },
      tx,
    );

    await recomputeTeamReliability(fresh.teamId, tx);

    await notificationsService.recordOutboxEvent(
      `outcome:accepted:${teamOutcomeId}`,
      "outcome.accepted",
      {
        outcomeId: teamOutcomeId,
        bookingId: fresh.bookingId,
        pitchOwnerId: fresh.report?.ownerId ?? null,
        teamId: fresh.teamId,
      },
      tx,
    );

    return toBookingTeamOutcomeDto(updated);
  });
}

/**
 * Disputes a reported outcome for a team.
 * Only the designated match captain for that team responds.
 * Creates an immutable dispute record, transitions state to DISPUTED, and does NOT change reliability.
 * Idempotent retry returns existing outcome; conflicting/opposite transitions throw 409.
 */
export async function disputeTeamOutcome(
  captainId: string,
  teamOutcomeId: string,
  reason: string,
  now: Date = new Date(),
): Promise<BookingTeamOutcome> {
  const parsed = disputeBookingOutcomeSchema.parse({ reason });
  const trimmedReason = parsed.reason;

  const outcome = await repo.findTeamOutcomeById(teamOutcomeId);
  if (!outcome) {
    throw new HttpError(404, "Team outcome not found", "NOT_FOUND");
  }

  const designatedCaptainId = getDesignatedMatchCaptainId(outcome);
  if (designatedCaptainId !== captainId) {
    throw new HttpError(
      403,
      "Only the designated match captain for this team can respond to the outcome",
      "FORBIDDEN",
    );
  }

  if (outcome.state === "DISPUTED") {
    if (outcome.dispute?.reason === trimmedReason) {
      return toBookingTeamOutcomeDto(outcome);
    }
    throw new HttpError(
      409,
      "Outcome has already been disputed with a different reason",
      "STATE_CONFLICT",
    );
  }
  if (outcome.state === "ACCEPTED") {
    throw new HttpError(
      409,
      "Cannot dispute an outcome that has already been accepted",
      "STATE_CONFLICT",
    );
  }
  if (outcome.state === "RESOLVED") {
    throw new HttpError(
      409,
      "Cannot dispute an outcome that has already been resolved",
      "STATE_CONFLICT",
    );
  }
  if (now.getTime() > outcome.responseDeadline.getTime()) {
    throw new HttpError(
      409,
      "The response deadline for this outcome has expired",
      "STATE_CONFLICT",
    );
  }

  return withTransaction(async (tx) => {
    const fresh = await repo.findTeamOutcomeById(teamOutcomeId, tx);
    if (!fresh) {
      throw new HttpError(404, "Team outcome not found", "NOT_FOUND");
    }
    if (fresh.state === "DISPUTED") {
      if (fresh.dispute?.reason === trimmedReason) {
        return toBookingTeamOutcomeDto(fresh);
      }
      throw new HttpError(
        409,
        "Outcome has already been disputed with a different reason",
        "STATE_CONFLICT",
      );
    }
    if (fresh.state !== "PENDING_RESPONSE") {
      throw new HttpError(
        409,
        `Cannot dispute outcome in ${fresh.state} state`,
        "STATE_CONFLICT",
      );
    }
    if (now.getTime() > fresh.responseDeadline.getTime()) {
      throw new HttpError(
        409,
        "The response deadline for this outcome has expired",
        "STATE_CONFLICT",
      );
    }

    const updated = await repo.createOutcomeDispute(
      {
        teamOutcomeId,
        captainId,
        reason: trimmedReason,
        createdAt: now,
      },
      tx,
    );

    await notificationsService.recordOutboxEvent(
      `outcome:disputed:${teamOutcomeId}`,
      "outcome.disputed",
      {
        outcomeId: teamOutcomeId,
        bookingId: fresh.bookingId,
        pitchOwnerId: fresh.report?.ownerId ?? null,
        captainId,
        teamId: fresh.teamId,
      },
      tx,
    );

    metrics.incrementCounter("disputes", { type: "booking_outcome" });
    logLifecycleTransition({
      actorId: captainId,
      bookingId: fresh.bookingId,
      teamId: fresh.teamId,
      transition: "outcome.dispute",
      previousState: fresh.state,
      nextState: "DISPUTED",
      metadata: { reason: trimmedReason },
    });

    // Dispute creates one immutable dispute and does not change reliability
    return toBookingTeamOutcomeDto(updated);
  });
}

/**
 * Automatically finalizes due team outcomes whose response deadline has passed without dispute.
 * Marks state ACCEPTED, sets finalizedAt = now, and recomputes TeamReliability for affected teams.
 */
export async function finalizeDueTeamOutcomes(
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<{ finalizedCount: number }> {
  if (tx) {
    const dueOutcomes = await repo.findDuePendingTeamOutcomes(now, tx);
    if (dueOutcomes.length === 0) {
      return { finalizedCount: 0 };
    }

    const ids = dueOutcomes.map((o) => o.id);
    await repo.markTeamOutcomesAccepted(ids, now, tx);

    const affectedTeamIds = Array.from(new Set(dueOutcomes.map((o) => o.teamId)));
    for (const teamId of affectedTeamIds) {
      await recomputeTeamReliability(teamId, tx);
    }

    for (const o of dueOutcomes) {
      await notificationsService.recordOutboxEvent(
        `outcome:accepted:${o.id}`,
        "outcome.accepted",
        {
          outcomeId: o.id,
          teamId: o.teamId,
        },
        tx,
      );
    }

    return { finalizedCount: dueOutcomes.length };
  }

  const dueOutcomes = await repo.findDuePendingTeamOutcomes(now);
  if (dueOutcomes.length === 0) {
    return { finalizedCount: 0 };
  }

  const byTeam = new Map<string, string[]>();
  for (const outcome of dueOutcomes) {
    const list = byTeam.get(outcome.teamId) ?? [];
    list.push(outcome.id);
    byTeam.set(outcome.teamId, list);
  }

  let finalizedCount = 0;
  for (const [teamId, outcomeIds] of byTeam.entries()) {
    await withTransaction(async (teamTx) => {
      await repo.markTeamOutcomesAccepted(outcomeIds, now, teamTx);
      await recomputeTeamReliability(teamId, teamTx);

      for (const oId of outcomeIds) {
        await notificationsService.recordOutboxEvent(
          `outcome:accepted:${oId}`,
          "outcome.accepted",
          {
            outcomeId: oId,
            teamId,
          },
          teamTx,
        );
      }
    });
    finalizedCount += outcomeIds.length;
  }

  return { finalizedCount };
}

export async function getTeamReliability(
  teamId: string,
  tx?: RepositoryContext,
) {
  return repo.findTeamReliability(teamId, tx);
}

export async function getBookingOutcomeReport(
  bookingId: string,
  tx?: RepositoryContext,
): Promise<BookingOutcomeReport | null> {
  const report = await repo.findOutcomeReportByBookingId(bookingId, tx);
  if (!report) return null;
  return toBookingOutcomeReportDto(report);
}

export async function getTeamOutcome(
  teamOutcomeId: string,
  tx?: RepositoryContext,
): Promise<BookingTeamOutcome> {
  const outcome = await repo.findTeamOutcomeById(teamOutcomeId, tx);
  if (!outcome) {
    throw new HttpError(404, "Team outcome not found", "NOT_FOUND");
  }
  return toBookingTeamOutcomeDto(outcome);
}

export function toTeamReliabilitySummary(
  teamId: string,
  rel: {
    teamId: string;
    completed: number;
    lateCancellations: number;
    noShows: number;
    resolvedCount: number;
    earnedQuarterPoints: number;
    percentage: number | null;
    updatedAt: Date | string;
  } | null,
): TeamReliabilitySummary {
  if (!rel) {
    return {
      teamId,
      completed: 0,
      lateCancellations: 0,
      noShows: 0,
      resolvedCount: 0,
      earnedQuarterPoints: 0,
      percentage: null,
      label: "NEW",
      updatedAt: new Date().toISOString(),
    };
  }
  const label =
    rel.percentage === null
      ? "NEW"
      : rel.percentage >= 80
        ? "RELIABLE"
        : "AT_RISK";
  return {
    teamId: rel.teamId,
    completed: rel.completed,
    lateCancellations: rel.lateCancellations,
    noShows: rel.noShows,
    resolvedCount: rel.resolvedCount,
    earnedQuarterPoints: rel.earnedQuarterPoints,
    percentage: rel.percentage,
    label,
    updatedAt:
      rel.updatedAt instanceof Date
        ? rel.updatedAt.toISOString()
        : String(rel.updatedAt),
  };
}

export async function getTeamReliabilitySummary(
  teamId: string,
  tx?: RepositoryContext,
): Promise<TeamReliabilitySummary> {
  const rel = await repo.findTeamReliability(teamId, tx);
  return toTeamReliabilitySummary(teamId, rel);
}

export async function getTeamReliabilityBatch(
  teamIds: string[],
  tx?: RepositoryContext,
): Promise<Map<string, TeamReliabilitySummary>> {
  const map = new Map<string, TeamReliabilitySummary>();
  if (teamIds.length === 0) {
    return map;
  }
  const records = await repo.findTeamReliabilitiesByTeamIds(teamIds, tx);
  const foundMap = new Map(records.map((r) => [r.teamId, r]));

  for (const teamId of teamIds) {
    const rel = foundMap.get(teamId) ?? null;
    map.set(teamId, toTeamReliabilitySummary(teamId, rel));
  }
  return map;
}

type OwnerQueueBooking = Awaited<ReturnType<typeof repo.findPendingOwnerReportBookings>>[number];

/** Pitch and team fields every owner queue item carries. */
function ownerQueueBookingFields(b: OwnerQueueBooking) {
  return {
    bookingId: b.id,
    pitchId: b.pitchId,
    pitchName: b.pitch.name,
    challengerTeamId: b.challengerTeamId,
    challengerTeamName: b.challengerTeam.name,
    opponentTeamId: b.opponentTeamId,
    opponentTeamName: b.opponentTeam.name,
    createdAt: b.createdAt.toISOString(),
  };
}

/** The reporting deadline when an outcome report is due now, otherwise null. */
function outcomeReportDeadlineIfDue(b: OwnerQueueBooking, now: Date): Date | null {
  const deadline = new Date(b.endAt.getTime() + OUTCOME_REPORT_WINDOW_MS);
  if (now.getTime() > deadline.getTime()) return null;
  if (b.status === "CONFIRMED") return now.getTime() >= b.endAt.getTime() ? deadline : null;
  if (b.status === "CANCELLED_BY_OWNER") return deadline;
  if (b.status === "CANCELLED_BY_TEAM" && b.isLateCancellation) return deadline;
  return null;
}

function scoreSubmissionDeadline(m: {
  endAt: Date;
  consensusWindow?: { closesAt: Date } | null;
}): Date {
  return m.consensusWindow?.closesAt ?? new Date(m.endAt.getTime() + RESULT_SUBMISSION_WINDOW_MS);
}

/** Booking statuses after which the Organizer books the challenge's Pitch again. */
const BOOK_AGAIN_STATUSES = new Set(["DECLINED", "EXPIRED", "CANCELLED_BY_OWNER"]);

type CaptainQueueType = "CAPTAIN_ANSWER" | "CAPTAIN_BOOK" | "CAPTAIN_BOOK_AGAIN" | "CAPTAIN_SCORE" | "CAPTAIN_MAJORITY";

const CAPTAIN_QUEUE_TITLES: Record<CaptainQueueType, string> = {
  CAPTAIN_ANSWER: "Answer a challenge",
  CAPTAIN_BOOK: "Book a Pitch",
  CAPTAIN_BOOK_AGAIN: "Book again",
  CAPTAIN_SCORE: "Submit the score",
  CAPTAIN_MAJORITY: "Review the agreed score",
};

function captainQueueItem(
  type: CaptainQueueType,
  key: string,
  a: {
    teamId: string;
    teamName: string;
    opponentTeamId: string;
    opponentTeamName: string;
    deadline: Date;
    createdAt: Date;
  },
  ids: { challengeId?: string; bookingId?: string; matchId?: string },
): ViewerActionQueueItem {
  return {
    id: `${type.toLowerCase()}_${key}`,
    type,
    ...ids,
    title: CAPTAIN_QUEUE_TITLES[type],
    description: `${a.teamName} v ${a.opponentTeamName}`,
    teamId: a.teamId,
    teamName: a.teamName,
    opponentTeamId: a.opponentTeamId,
    opponentTeamName: a.opponentTeamName,
    deadline: a.deadline.toISOString(),
    canAct: true,
    createdAt: a.createdAt.toISOString(),
  };
}

/**
 * The viewer's items as a Captain. A challenge whose latest Booking is waiting
 * or confirmed needs nothing; one whose latest Booking was declined, expired
 * or cancelled by the Pitch Owner is booked again.
 */
async function getCaptainQueueItems(userId: string, now: Date): Promise<ViewerActionQueueItem[]> {
  const [challengeActions, resultActions] = await Promise.all([
    matchmakingService.getCaptainChallengeActions(userId, now),
    matchesService.getCaptainResultActions(userId, now),
  ]);

  const toBook = challengeActions.filter((a) => a.kind === "book").map((a) => a.challengeId);
  const latestBooking = new Map<string, { id: string; status: string }>();
  for (const b of await repo.findBookingsByChallengeIds(toBook)) {
    if (b.challengeId && !latestBooking.has(b.challengeId)) latestBooking.set(b.challengeId, b);
  }

  const items: ViewerActionQueueItem[] = [];
  for (const a of challengeActions) {
    const ids = { challengeId: a.challengeId };
    if (a.kind === "answer") {
      items.push(captainQueueItem("CAPTAIN_ANSWER", a.challengeId, a, ids));
      continue;
    }
    const latest = latestBooking.get(a.challengeId);
    if (!latest || latest.status === "CANCELLED_BY_TEAM") {
      items.push(captainQueueItem("CAPTAIN_BOOK", a.challengeId, a, ids));
    } else if (BOOK_AGAIN_STATUSES.has(latest.status)) {
      items.push(captainQueueItem("CAPTAIN_BOOK_AGAIN", a.challengeId, a, { ...ids, bookingId: latest.id }));
    }
  }
  for (const a of resultActions) {
    const type = a.kind === "score" ? "CAPTAIN_SCORE" : "CAPTAIN_MAJORITY";
    items.push(captainQueueItem(type, `${a.matchId}_${a.teamId}`, a, { matchId: a.matchId, bookingId: a.bookingId }));
  }
  return items;
}

export async function getViewerActionQueue(
  userId: string,
  userRoles: string[] = [],
  now: Date = new Date(),
): Promise<ViewerActionQueueResponse> {
  const ownerConfirmationsPending: ViewerActionQueueItem[] = [];
  const ownerReportsPending: ViewerActionQueueItem[] = [];
  const ownerScoresPending: ViewerActionQueueItem[] = [];
  const captainReviewsPending: ViewerActionQueueItem[] = [];
  const adminDisputesPending: ViewerActionQueueItem[] = [];

  const ownedPitchIds = await pitchesService.getOwnedPitchIds(userId);

  // 1. Pitch Owner pending booking confirmations
  const pendingBookingsRaw = await repo.findPendingOwnerBookings(ownedPitchIds);
  for (const b of pendingBookingsRaw) {
    if (now.getTime() < b.ownerResponseDeadline.getTime()) {
      ownerConfirmationsPending.push({
        ...ownerQueueBookingFields(b),
        id: `owner_confirmation_${b.id}`,
        type: "OWNER_CONFIRMATION",
        title: `Booking Request: ${b.pitch.name}`,
        description: `${b.challengerTeam.name} vs ${b.opponentTeam.name}`,
        deadline: b.ownerResponseDeadline.toISOString(),
        canAct: true,
      });
    }
  }

  // 2. Pitch Owner pending outcome reports
  const pendingReportBookings = await repo.findPendingOwnerReportBookings(ownedPitchIds);
  for (const b of pendingReportBookings) {
    const reportingDeadline = outcomeReportDeadlineIfDue(b, now);
    if (!reportingDeadline) continue;
    const teams = `${b.challengerTeam.name} vs ${b.opponentTeam.name}`;
    const { title, description } =
      b.status === "CANCELLED_BY_OWNER"
        ? {
            title: `Report Cancelled Booking: ${b.pitch.name}`,
            description: `Cancelled by owner. Exclusion report for ${teams}`,
          }
        : b.status === "CANCELLED_BY_TEAM"
          ? {
              title: `Report Late Cancellation: ${b.pitch.name}`,
              description: `Late cancellation. Report late outcome for ${teams}`,
            }
          : { title: `Report Match Outcome: ${b.pitch.name}`, description: teams };
    ownerReportsPending.push({
      ...ownerQueueBookingFields(b),
      id: `owner_report_${b.id}`,
      type: "OWNER_REPORT",
      title,
      description,
      deadline: reportingDeadline.toISOString(),
      canAct: true,
    });
  }

  // 3. Pitch Owner pending score submissions
  const scoreMatchesRaw = await matchesService.getPendingOwnerScoreMatches(
    userId,
    now,
  );
  for (const m of scoreMatchesRaw) {
    ownerScoresPending.push({
      id: `owner_score_${m.id}`,
      bookingId: m.bookingId,
      matchId: m.id,
      type: "OWNER_SCORE",
      title: `Submit Match Score: ${m.booking.pitch.name}`,
      description: `${m.homeTeam.name} vs ${m.awayTeam.name}`,
      pitchId: m.booking.pitchId,
      pitchName: m.booking.pitch.name,
      // A match's home team is the Booking's challenger team (see matches.service scheduleFromConfirmedBooking).
      challengerTeamId: m.homeTeamId,
      challengerTeamName: m.homeTeam.name,
      opponentTeamId: m.awayTeamId,
      opponentTeamName: m.awayTeam.name,
      deadline: scoreSubmissionDeadline(m).toISOString(),
      canAct: true,
      createdAt: m.createdAt.toISOString(),
    });
  }

  // 4. Captain pending outcome reviews
  const pendingOutcomes = await repo.findPendingCaptainOutcomes(userId, now);
  for (const outcome of pendingOutcomes) {
    const teamName =
      outcome.booking.challengerTeamId === outcome.teamId
        ? outcome.booking.challengerTeam.name
        : outcome.booking.opponentTeam.name;

    captainReviewsPending.push({
      id: `captain_review_${outcome.id}`,
      bookingId: outcome.bookingId,
      challengerTeamId: outcome.booking.challengerTeamId,
      challengerTeamName: outcome.booking.challengerTeam.name,
      opponentTeamId: outcome.booking.opponentTeamId,
      opponentTeamName: outcome.booking.opponentTeam.name,
      type: "CAPTAIN_REVIEW",
      title: `Review Outcome for ${teamName}`,
      description: `Owner reported ${outcome.type}. Review and accept or dispute before deadline.`,
      pitchName: outcome.booking.pitch.name,
      pitchId: outcome.booking.pitchId,
      teamId: outcome.teamId,
      teamName,
      outcomeId: outcome.id,
      outcomeType: outcome.type,
      state: outcome.state,
      deadline: outcome.responseDeadline.toISOString(),
      canAct: true,
      createdAt: outcome.createdAt.toISOString(),
    });
  }

  // 5. Admin open disputes
  if (userRoles.includes("ADMIN")) {
    const openDisputes = await repo.findOpenDisputes();
    for (const d of openDisputes) {
      const teamName =
        d.teamOutcome.booking.challengerTeamId === d.teamOutcome.teamId
          ? d.teamOutcome.booking.challengerTeam.name
          : d.teamOutcome.booking.opponentTeam.name;

      adminDisputesPending.push({
        id: `admin_dispute_${d.id}`,
        bookingId: d.teamOutcome.bookingId,
        type: "ADMIN_DISPUTE",
        title: `Resolve Dispute: ${teamName}`,
        description: `Captain disputed "${d.teamOutcome.type}": ${d.reason}`,
        pitchName: d.teamOutcome.booking.pitch.name,
        pitchId: d.teamOutcome.booking.pitchId,
        teamId: d.teamOutcome.teamId,
        teamName,
        outcomeId: d.teamOutcome.id,
        outcomeType: d.teamOutcome.type,
        disputeId: d.id,
        disputeStatus: d.status,
        state: d.teamOutcome.state,
        canAct: true,
        createdAt: d.createdAt.toISOString(),
      });
    }
  }

  // 6. A Captain's challenge and score actions. They go in `items` only.
  const captainItems = await getCaptainQueueItems(userId, now);

  const items = [
    ...ownerConfirmationsPending,
    ...ownerReportsPending,
    ...ownerScoresPending,
    ...captainReviewsPending,
    ...adminDisputesPending,
    ...captainItems,
  ];

  // Sorted by deadline (earliest deadline first)
  const sortByDeadline = (a: ViewerActionQueueItem, b: ViewerActionQueueItem) => {
    if (!a.deadline && !b.deadline) return 0;
    if (!a.deadline) return 1;
    if (!b.deadline) return -1;
    return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
  };

  for (const list of [
    items,
    ownerConfirmationsPending,
    ownerReportsPending,
    ownerScoresPending,
    captainReviewsPending,
    adminDisputesPending,
  ]) {
    list.sort(sortByDeadline);
  }

  return {
    items,
    ownerConfirmationsPending,
    ownerReportsPending,
    ownerScoresPending,
    captainReviewsPending,
    adminDisputesPending,
  };
}

// ---------------------------------------------------------------------------
// Owner Actions Queue (M13-T06)
// ---------------------------------------------------------------------------

export async function getOwnerActions(
  ownerId: string,
  now: Date = new Date(),
): Promise<OwnerActionsResponse> {
  const ownedPitchIds = await pitchesService.getOwnedPitchIds(ownerId);

  // 1. Pending booking confirmation requests
  const pendingBookingsRaw = await repo.findPendingOwnerBookings(ownedPitchIds);
  const pendingBookings: OwnerBookingActionItem[] = pendingBookingsRaw.map((b) => ({
    ...ownerQueueBookingFields(b),
    id: b.id,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    priceAmountMinor: b.priceAmountMinor,
    currency: b.currency,
    status: b.status,
    deadline: b.ownerResponseDeadline.toISOString(),
  }));

  // 2. Pending outcome reports due
  const outcomeBookingsRaw = await repo.findPendingOwnerReportBookings(ownedPitchIds);
  const outcomeReportsDue: OwnerOutcomeActionItem[] = [];
  for (const b of outcomeBookingsRaw) {
    const reportingDeadline = outcomeReportDeadlineIfDue(b, now);
    if (!reportingDeadline) continue;
    outcomeReportsDue.push({
      ...ownerQueueBookingFields(b),
      id: `outcome_${b.id}`,
      startAt: b.startAt.toISOString(),
      endAt: b.endAt.toISOString(),
      status: b.status,
      deadline: reportingDeadline.toISOString(),
    });
  }

  // 3. Score submissions due
  const scoreMatchesRaw = await matchesService.getPendingOwnerScoreMatches(
    ownerId,
    now,
  );
  const scoreSubmissionsDue: OwnerScoreActionItem[] = scoreMatchesRaw.map((m) => ({
    id: `score_${m.id}`,
    matchId: m.id,
    bookingId: m.bookingId,
    pitchId: m.booking.pitchId,
    pitchName: m.booking.pitch.name,
    homeTeamId: m.homeTeamId,
    homeTeamName: m.homeTeam.name,
    awayTeamId: m.awayTeamId,
    awayTeamName: m.awayTeam.name,
    startAt: m.startAt.toISOString(),
    endAt: m.endAt.toISOString(),
    status: m.status,
    deadline: scoreSubmissionDeadline(m).toISOString(),
    submittedRoles: m.resultSubmissions.map((s) => s.role),
    createdAt: m.createdAt.toISOString(),
  }));

  // 4. Active disputes on owner pitches
  const [outcomeDisputesRaw, matchDisputesRaw] = await Promise.all([
    repo.findOpenDisputesForOwner(ownedPitchIds),
    matchesService.getOpenMatchResultDisputesForOwner(ownerId),
  ]);

  const activeDisputes: OwnerDisputeActionItem[] = [
    ...outcomeDisputesRaw.map((d) => ({
      id: d.id,
      disputeType: "BOOKING_OUTCOME" as const,
      bookingId: d.teamOutcome.bookingId,
      matchId: null,
      pitchId: d.teamOutcome.booking.pitchId,
      pitchName: d.teamOutcome.booking.pitch.name,
      teamId: d.teamOutcome.teamId,
      teamName: d.teamOutcome.team.name,
      reason: d.reason,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
    })),
    ...matchDisputesRaw.map((d) => ({
      id: d.id,
      disputeType: "MATCH_RESULT" as const,
      bookingId: d.match.bookingId,
      matchId: d.matchId,
      pitchId: d.match.booking.pitchId,
      pitchName: d.match.booking.pitch.name,
      teamId: d.match.homeTeamId,
      teamName: `${d.match.homeTeam.name} vs ${d.match.awayTeam.name}`,
      reason: d.reason,
      status: d.status,
      createdAt: d.createdAt.toISOString(),
    })),
  ];

  const counts: OwnerActionsCounts = {
    pendingBookings: pendingBookings.length,
    outcomeReportsDue: outcomeReportsDue.length,
    scoreSubmissionsDue: scoreSubmissionsDue.length,
    activeDisputes: activeDisputes.length,
    total:
      pendingBookings.length +
      outcomeReportsDue.length +
      scoreSubmissionsDue.length +
      activeDisputes.length,
  };

  return {
    pendingBookings,
    outcomeReportsDue,
    scoreSubmissionsDue,
    activeDisputes,
    counts,
  };
}

export interface BookingOutcomeVerificationGateResult {
  permitted: boolean;
  status: 'PERMITTED' | 'PENDING_OUTCOMES' | 'OUTCOME_CONFLICT';
  reason?: string;
}

/**
 * Asserts whether booking outcomes permit match verification (Milestone 11).
 * Requires both resolved team outcomes to be COMPLETED.
 * Pending outcomes delay final verification; NO_SHOW, LATE_CANCELLATION,
 * or EXCLUDED_OWNER_CANCELLATION creates an outcome conflict.
 */
export async function assertBookingOutcomesPermitVerification(
  bookingId: string,
  tx?: RepositoryContext,
): Promise<BookingOutcomeVerificationGateResult> {
  const report = await repo.findOutcomeReportByBookingId(bookingId, tx);
  if (!report || (report.teamOutcomes ?? []).length < 2) {
    return {
      permitted: false,
      status: 'PENDING_OUTCOMES',
      reason: 'Booking outcome report has not been submitted yet',
    };
  }

  const outcomes = report.teamOutcomes ?? [];
  const anyPending = outcomes.some(
    (o) =>
      o.state === 'PENDING_RESPONSE' ||
      (o.state === 'DISPUTED' && o.dispute?.status === 'OPEN'),
  );
  if (anyPending) {
    return {
      permitted: false,
      status: 'PENDING_OUTCOMES',
      reason: 'Booking team outcomes are pending captain review or dispute resolution',
    };
  }

  const nonCompleted = outcomes.find((o) => o.type !== 'COMPLETED');
  if (nonCompleted) {
    return {
      permitted: false,
      status: 'OUTCOME_CONFLICT',
      reason: `Booking outcome indicates ${nonCompleted.type}`,
    };
  }

  return {
    permitted: true,
    status: 'PERMITTED',
  };
}

// ---------------------------------------------------------------------------
// Reconciliation Service Functions (M13-T03)
// ---------------------------------------------------------------------------

export async function getActiveBookingDeadlines(
  tx?: RepositoryContext,
): Promise<Array<{ resourceId: string; deadline: Date }>> {
  const items = await repo.findActiveBookingsForReconciliation(tx);
  return items.map((b) => ({
    resourceId: b.id,
    deadline: b.ownerResponseDeadline,
  }));
}

export async function getActiveBookingRequestReminders(
  now: Date = new Date(),
  tx?: RepositoryContext,
): Promise<Array<{ resourceId: string; deadline: Date }>> {
  const items = await repo.findActiveBookingsForReconciliation(tx);
  return pendingReminders(
    items.map((b) => ({ resourceId: b.id, ...requestAction(b) })),
    now,
  );
}

export async function getActiveOutcomeDeadlines(
  tx?: RepositoryContext,
): Promise<Array<{ resourceId: string; deadline: Date }>> {
  const items = await repo.findActiveOutcomesForReconciliation(tx);
  return items.map((o) => ({
    resourceId: o.id,
    deadline: o.responseDeadline,
  }));
}
