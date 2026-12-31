import type {
  BookingOutcomeDisputeStatus,
  MatchResultDisputeStatus,
} from "@prisma/client";
import type {
  CreatePitchOwnerDto,
  CreatePitchOwnerResponse,
  PitchOwnerListResponse,
  ResetPitchOwnerPasswordResponse,
  ResolveDisputeInput,
  ResolveMatchResultDisputeInput,
} from "@footconnect/shared";
import { HttpError } from "../../middleware/error-handler";
import { withTransaction } from "../../lib/transaction";
import * as authService from "../auth/auth.service";
import * as bookingsService from "../bookings/bookings.service";
import * as matchesService from "../matches/matches.service";
import * as notificationsService from "../notifications/notifications.service";
import * as tournamentsService from "../tournaments/tournaments.service";
import * as usersService from "../users/users.service";
import * as repo from "./admin.repository";

export function toDisputeDto(d: repo.BookingOutcomeDisputeWithRelations) {
  return {
    id: d.id,
    teamOutcomeId: d.teamOutcomeId,
    captainId: d.captainId,
    reason: d.reason,
    status: d.status,
    createdAt:
      d.createdAt instanceof Date ? d.createdAt.toISOString() : String(d.createdAt),
    resolvedAt: d.resolvedAt
      ? d.resolvedAt instanceof Date
        ? d.resolvedAt.toISOString()
        : String(d.resolvedAt)
      : null,
    resolvedById: d.resolvedById ?? null,
    resolutionNotes: d.resolutionNotes ?? null,
    captain: d.captain,
    resolvedBy: d.resolvedBy,
    teamOutcome: {
      id: d.teamOutcome.id,
      reportId: d.teamOutcome.reportId,
      bookingId: d.teamOutcome.bookingId,
      teamId: d.teamOutcome.teamId,
      type: d.teamOutcome.type,
      state: d.teamOutcome.state,
      responseDeadline:
        d.teamOutcome.responseDeadline instanceof Date
          ? d.teamOutcome.responseDeadline.toISOString()
          : String(d.teamOutcome.responseDeadline),
      finalizedAt: d.teamOutcome.finalizedAt
        ? d.teamOutcome.finalizedAt instanceof Date
          ? d.teamOutcome.finalizedAt.toISOString()
          : String(d.teamOutcome.finalizedAt)
        : null,
      createdAt:
        d.teamOutcome.createdAt instanceof Date
          ? d.teamOutcome.createdAt.toISOString()
          : String(d.teamOutcome.createdAt),
      updatedAt:
        d.teamOutcome.updatedAt instanceof Date
          ? d.teamOutcome.updatedAt.toISOString()
          : String(d.teamOutcome.updatedAt),
      team: d.teamOutcome.team,
      booking: {
        id: d.teamOutcome.booking.id,
        pitchId: d.teamOutcome.booking.pitchId,
        pitch: d.teamOutcome.booking.pitch,
        challengerTeam: d.teamOutcome.booking.challengerTeam,
        opponentTeam: d.teamOutcome.booking.opponentTeam,
        startAt:
          d.teamOutcome.booking.startAt instanceof Date
            ? d.teamOutcome.booking.startAt.toISOString()
            : String(d.teamOutcome.booking.startAt),
        endAt:
          d.teamOutcome.booking.endAt instanceof Date
            ? d.teamOutcome.booking.endAt.toISOString()
            : String(d.teamOutcome.booking.endAt),
      },
      report: {
        id: d.teamOutcome.report.id,
        ownerId: d.teamOutcome.report.ownerId,
        owner: d.teamOutcome.report.owner,
        reportedAt:
          d.teamOutcome.report.reportedAt instanceof Date
            ? d.teamOutcome.report.reportedAt.toISOString()
            : String(d.teamOutcome.report.reportedAt),
        notes: d.teamOutcome.report.notes,
      },
    },
  };
}

export async function listBookingOutcomeDisputes(filters?: {
  status?: BookingOutcomeDisputeStatus;
}) {
  const disputes = await repo.findBookingOutcomeDisputes(filters);
  return disputes.map(toDisputeDto);
}

export async function resolveBookingOutcomeDispute(
  resolverId: string,
  disputeId: string,
  input: ResolveDisputeInput,
  now: Date = new Date(),
) {
  const trimmedReason = input.reason.trim();
  const existing = await repo.findBookingOutcomeDisputeById(disputeId);
  if (!existing) {
    throw new HttpError(404, "Booking outcome dispute not found", "NOT_FOUND");
  }

  // Idempotency check on already RESOLVED dispute
  if (existing.status === "RESOLVED") {
    if (
      existing.teamOutcome.type === input.outcome &&
      existing.resolutionNotes === trimmedReason
    ) {
      return toDisputeDto(existing);
    }
    throw new HttpError(
      409,
      "Dispute has already been resolved with different outcome or reason",
      "STATE_CONFLICT",
    );
  }

  const { tournamentMatchId } = existing.teamOutcome.booking;
  let queueJobs: (() => Promise<void>) | undefined;
  const resolved = await withTransaction(async (tx) => {
    const captainDeleted = (await usersService.getDeletedUserIds([existing.captainId], tx)).size > 0;
    const tournamentLocks = tournamentMatchId
      ? await tournamentsService.lockForCorrection(tournamentMatchId, tx)
      : null;
    const fresh = await repo.findBookingOutcomeDisputeById(disputeId, tx);
    if (!fresh) {
      throw new HttpError(404, "Booking outcome dispute not found", "NOT_FOUND");
    }

    if (fresh.status === "RESOLVED") {
      if (
        fresh.teamOutcome.type === input.outcome &&
        fresh.resolutionNotes === trimmedReason
      ) {
        return toDisputeDto(fresh);
      }
      throw new HttpError(
        409,
        "Dispute has already been resolved with different outcome or reason",
        "STATE_CONFLICT",
      );
    }

    const updated = await repo.updateDisputeAndOutcome(
      {
        disputeId,
        teamOutcomeId: fresh.teamOutcomeId,
        resolverId,
        selectedOutcome: input.outcome,
        reason: trimmedReason,
        resolvedAt: now,
        openingReason: captainDeleted ? usersService.ERASED_TEXT : undefined,
      },
      tx,
    );

    // Atomically recompute only the affected team's reliability
    await bookingsService.recomputeTeamReliability(fresh.teamOutcome.teamId, tx);
    if (tournamentMatchId && tournamentLocks) {
      queueJobs = await tournamentsService.correctNoShow(resolverId, tournamentMatchId, tournamentLocks, now, tx);
    }

    await notificationsService.recordOutboxEvent(
      `outcome:resolved:${fresh.teamOutcomeId}`,
      "outcome.resolved",
      {
        outcomeId: fresh.teamOutcomeId,
        disputeId,
        pitchOwnerId: fresh.teamOutcome.report.ownerId,
        // Without one, the Team's Captain now is told.
        captainId: captainDeleted ? null : fresh.captainId,
        teamId: fresh.teamOutcome.teamId,
      },
      tx,
    );

    return toDisputeDto(updated);
  });
  await queueJobs?.();
  return resolved;
}

export async function listMatchResultDisputes(filters?: {
  status?: MatchResultDisputeStatus;
}) {
  return matchesService.listMatchResultDisputes(filters);
}

export async function resolveMatchResultDispute(
  resolverId: string,
  disputeId: string,
  input: ResolveMatchResultDisputeInput,
  now: Date = new Date(),
) {
  return matchesService.resolveMatchResultDispute(
    resolverId,
    disputeId,
    input,
    now,
  );
}

/** Onboard a Pitch Owner. The temporary password is returned here only, so the Admin can pass it on. */
export function createPitchOwner(input: CreatePitchOwnerDto): Promise<CreatePitchOwnerResponse> {
  return authService.createPitchOwnerAccount(input);
}

export function listPitchOwners(): Promise<PitchOwnerListResponse> {
  return authService.listPitchOwnerAccounts();
}

/** Issue a new temporary password to a Pitch Owner who lost theirs. Shown once; signs them out everywhere. */
export function resetPitchOwnerPassword(id: string): Promise<ResetPitchOwnerPasswordResponse> {
  return authService.resetPitchOwnerPassword(id);
}
