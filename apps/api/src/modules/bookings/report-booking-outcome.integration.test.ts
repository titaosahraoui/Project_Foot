/**
 * Integration tests for Owner Outcome Reporting (Milestone 10 - Task 03).
 *
 * Covers:
 * - reportBookingOutcome(ownerId, bookingId, input, now)
 *
 * Verifies:
 * - Only the pitch owner may report, once, within 24 hours after scheduled end.
 * - For played CONFIRMED booking: requires one outcome for each team using COMPLETED or NO_SHOW.
 * - For CANCELLED_BY_OWNER: requires both EXCLUDED_OWNER_CANCELLATION.
 * - For late CANCELLED_BY_TEAM: requires LATE_CANCELLATION for responsible team and COMPLETED for other team.
 * - Early team cancellation creates no reputation report.
 * - Immutable report and team outcomes rows are stored with response deadline = reportedAt + 24h.
 * - Does NOT update TeamReliability yet.
 * - Idempotent retry returns existing report; changed payload conflicts (409).
 * - Tests cover:
 *   1. Reliable team receiving COMPLETED while opponent receives NO_SHOW
 *   2. Invalid mixed owner cancellation
 *   3. Early / late report
 *   4. Wrong owner
 *   5. Retry (idempotency and payload change conflict)
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { prisma } from "../../lib/prisma";
import { HttpError } from "../../middleware/error-handler";
import * as bookingsService from "./bookings.service";

describe("owner outcome reporting (integration - M10-T03)", () => {
  const baseTime = new Date("2026-11-28T10:00:00.000Z");
  const slotStart = new Date("2026-11-28T18:00:00.000Z");
  const slotEnd = new Date("2026-11-28T19:30:00.000Z");

  let pitchOwnerId: string;
  let organizerId: string;
  let opponentCaptainId: string;
  let otherUserId: string;

  let pitchId: string;
  let challengerTeamId: string;
  let opponentTeamId: string;
  let challengeId: string;
  let challengerAvailId: string;
  let opponentAvailId: string;

  const createdBookingIds: string[] = [];
  const createdChallengeIds: string[] = [];
  const createdReportIds: string[] = [];

  beforeAll(async () => {
    const runId = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // 1. Seed users
    const [pOwner, orgUser, oCap, other] = await Promise.all([
      prisma.user.create({
        data: {
          email: `owner_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Pitch Owner M10T03",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `organizer_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Organizer Captain",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `oppcaptain_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Opponent Captain",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `other_${runId}@example.com`,
          passwordHash: "hash",
          displayName: "Other User M10T03",
          roles: ["PLAYER"],
        },
      }),
    ]);
    pitchOwnerId = pOwner.id;
    organizerId = orgUser.id;
    opponentCaptainId = oCap.id;
    otherUserId = other.id;

    // 2. Pitch
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `M10-T03 Arena ${runId}`,
        address: "707 Reputation Rd",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 300000,
        currency: "DZD",
        isActive: true,
      },
    });
    pitchId = pitch.id;

    // 3. Teams
    const [challengerTeam, opponentTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Challenger ${runId}`,
          lat: 36.75,
          lng: 3.05,
        },
      }),
      prisma.team.create({
        data: {
          name: `Opponent ${runId}`,
          lat: 36.76,
          lng: 3.06,
        },
      }),
    ]);
    challengerTeamId = challengerTeam.id;
    opponentTeamId = opponentTeam.id;

    // 4. Team memberships
    await Promise.all([
      prisma.teamMembership.create({
        data: { teamId: challengerTeamId, userId: organizerId, role: "CAPTAIN" },
      }),
      prisma.teamMembership.create({
        data: { teamId: opponentTeamId, userId: opponentCaptainId, role: "CAPTAIN" },
      }),
    ]);

    // 5. Availability & Challenge
    const [challengerAvail, opponentAvail] = await Promise.all([
      prisma.teamAvailability.create({
        data: {
          teamId: challengerTeamId,
          createdById: organizerId,
          startAt: slotStart,
          endAt: slotEnd,
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 10,
          eloTolerance: 150,
          format: "FIVE_A_SIDE",
          expiresAt: slotStart,
        },
      }),
      prisma.teamAvailability.create({
        data: {
          teamId: opponentTeamId,
          createdById: opponentCaptainId,
          startAt: slotStart,
          endAt: slotEnd,
          originLat: 36.76,
          originLng: 3.06,
          radiusKm: 10,
          eloTolerance: 150,
          format: "FIVE_A_SIDE",
          expiresAt: slotStart,
        },
      }),
    ]);

    challengerAvailId = challengerAvail.id;
    opponentAvailId = opponentAvail.id;

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId,
        opponentTeamId,
        challengerAvailabilityId: challengerAvail.id,
        opponentAvailabilityId: opponentAvail.id,
        organizerUserId: organizerId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        status: "ACCEPTED",
        startAt: slotStart,
        endAt: slotEnd,
        responseDeadline: new Date(baseTime.getTime() + 2 * 3600 * 1000),
        bookingDeadline: new Date(baseTime.getTime() + 4 * 3600 * 1000),
      },
    });
    challengeId = challenge.id;
  });

  afterAll(async () => {
    try {
      if (createdReportIds.length > 0) {
        await prisma.bookingOutcomeReport.deleteMany({
          where: { id: { in: createdReportIds } },
        });
      }
      if (createdBookingIds.length > 0) {
        await prisma.booking.deleteMany({
          where: { id: { in: createdBookingIds } },
        });
      }
      await prisma.teamReliability.deleteMany({
        where: { teamId: { in: [challengerTeamId, opponentTeamId] } },
      });
      await prisma.matchChallenge.deleteMany({ where: { id: { in: [challengeId, ...createdChallengeIds] } } });
      await prisma.teamMembership.deleteMany({
        where: { teamId: { in: [challengerTeamId, opponentTeamId] } },
      });
      await prisma.teamAvailability.deleteMany({
        where: { teamId: { in: [challengerTeamId, opponentTeamId] } },
      });
      await prisma.team.deleteMany({ where: { id: { in: [challengerTeamId, opponentTeamId] } } });
      await prisma.pitch.deleteMany({ where: { id: pitchId } });
      await prisma.user.deleteMany({
        where: { id: { in: [pitchOwnerId, organizerId, opponentCaptainId, otherUserId] } },
      });
    } catch {
      // ignore cleanup errors
    }
  });

  let slotCounter = 0;

  async function createTestBooking(overrides: Partial<any> = {}) {
    slotCounter += 1;
    const bStart = overrides.startAt ?? new Date(slotStart.getTime() + slotCounter * 86400000);
    const bEnd = overrides.endAt ?? new Date(slotEnd.getTime() + slotCounter * 86400000);
    const ch = await prisma.matchChallenge.create({
      data: {
        challengerTeamId,
        opponentTeamId,
        challengerAvailabilityId: challengerAvailId,
        opponentAvailabilityId: opponentAvailId,
        organizerUserId: organizerId,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        status: "ACCEPTED",
        startAt: bStart,
        endAt: bEnd,
        responseDeadline: new Date(baseTime.getTime() + 2 * 3600 * 1000),
        bookingDeadline: new Date(baseTime.getTime() + 4 * 3600 * 1000),
      },
    });
    createdChallengeIds.push(ch.id);

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: ch.id,
        organizerUserId: organizerId,
        challengerTeamId,
        opponentTeamId,
        startAt: bStart,
        endAt: bEnd,
        priceAmountMinor: 300000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(baseTime.getTime() + 2 * 3600 * 1000),
        confirmedAt: baseTime,
        ...overrides,
      },
      include: {
        pitch: true,
      },
    });
    createdBookingIds.push(booking.id);
    return booking;
  }

  it("1. allows pitch owner to report COMPLETED for challenger and NO_SHOW for opponent after match end", async () => {
    const booking = await createTestBooking();
    // 2 hours after scheduled end
    const reportTime = new Date(booking.endAt.getTime() + 2 * 3600 * 1000);

    const report = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      booking.id,
      {
        notes: "Great match, opponent failed to arrive.",
        outcomes: [
          { teamId: challengerTeamId, type: "COMPLETED" },
          { teamId: opponentTeamId, type: "NO_SHOW" },
        ],
      },
      reportTime,
    );

    createdReportIds.push(report.id);

    // Verify report fields
    expect(report.id).toBeDefined();
    expect(report.bookingId).toBe(booking.id);
    expect(report.ownerId).toBe(pitchOwnerId);
    expect(report.notes).toBe("Great match, opponent failed to arrive.");
    expect(new Date(report.reportedAt).getTime()).toBe(reportTime.getTime());

    // Verify team outcomes
    expect(report.teamOutcomes).toHaveLength(2);
    const challengerOut = report.teamOutcomes?.find((o) => o.teamId === challengerTeamId);
    const opponentOut = report.teamOutcomes?.find((o) => o.teamId === opponentTeamId);

    expect(challengerOut).toBeDefined();
    expect(challengerOut?.type).toBe("COMPLETED");
    expect(challengerOut?.state).toBe("PENDING_RESPONSE");
    // Deadline must be reportedAt + 24 hours
    const expectedDeadline = new Date(reportTime.getTime() + 24 * 3600 * 1000);
    expect(new Date(challengerOut!.responseDeadline).getTime()).toBe(expectedDeadline.getTime());
    expect(challengerOut?.finalizedAt).toBeNull();

    expect(opponentOut).toBeDefined();
    expect(opponentOut?.type).toBe("NO_SHOW");
    expect(opponentOut?.state).toBe("PENDING_RESPONSE");
    expect(new Date(opponentOut!.responseDeadline).getTime()).toBe(expectedDeadline.getTime());
    expect(opponentOut?.finalizedAt).toBeNull();

    // Verify persisted rows in DB
    const dbReport = await prisma.bookingOutcomeReport.findUnique({
      where: { id: report.id },
      include: { teamOutcomes: true },
    });
    expect(dbReport).not.toBeNull();
    expect(dbReport?.teamOutcomes).toHaveLength(2);

    // CRITICAL: Verify TeamReliability is NOT updated or created yet
    const challengerReliability = await prisma.teamReliability.findUnique({
      where: { teamId: challengerTeamId },
    });
    const opponentReliability = await prisma.teamReliability.findUnique({
      where: { teamId: opponentTeamId },
    });
    expect(challengerReliability).toBeNull();
    expect(opponentReliability).toBeNull();
  });

  it("2. rejects invalid mixed owner cancellation and requires both EXCLUDED_OWNER_CANCELLATION", async () => {
    const booking = await createTestBooking({
      status: "CANCELLED_BY_OWNER",
      cancelledAt: baseTime,
      cancelledByUserId: pitchOwnerId,
      cancellationReason: "Pitch maintenance emergency",
    });

    const reportTime = new Date(booking.endAt.getTime() + 3600 * 1000);

    // Invalid mixed: one COMPLETED, one EXCLUDED_OWNER_CANCELLATION
    await expect(
      bookingsService.reportBookingOutcome(
        pitchOwnerId,
        booking.id,
        {
          outcomes: [
            { teamId: challengerTeamId, type: "COMPLETED" },
            { teamId: opponentTeamId, type: "EXCLUDED_OWNER_CANCELLATION" },
          ],
        },
        reportTime,
      ),
    ).rejects.toThrow(HttpError);

    // Valid: both EXCLUDED_OWNER_CANCELLATION
    const report = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      booking.id,
      {
        notes: "Owner emergency cancellation reported to both teams.",
        outcomes: [
          { teamId: challengerTeamId, type: "EXCLUDED_OWNER_CANCELLATION" },
          { teamId: opponentTeamId, type: "EXCLUDED_OWNER_CANCELLATION" },
        ],
      },
      reportTime,
    );

    createdReportIds.push(report.id);
    expect(report.teamOutcomes).toHaveLength(2);
    expect(report.teamOutcomes?.every((o) => o.type === "EXCLUDED_OWNER_CANCELLATION")).toBe(true);

    // Booking cancellation evidence remains immutable
    const reloadedBooking = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(reloadedBooking?.cancelledByUserId).toBe(pitchOwnerId);
    expect(reloadedBooking?.cancellationReason).toBe("Pitch maintenance emergency");
  });

  it("3. rejects early report before scheduled end and late report past 24 hours", async () => {
    const booking = await createTestBooking();

    // Early report: 10 minutes before scheduled end
    const earlyTime = new Date(booking.endAt.getTime() - 10 * 60 * 1000);
    await expect(
      bookingsService.reportBookingOutcome(
        pitchOwnerId,
        booking.id,
        {
          outcomes: [
            { teamId: challengerTeamId, type: "COMPLETED" },
            { teamId: opponentTeamId, type: "COMPLETED" },
          ],
        },
        earlyTime,
      ),
    ).rejects.toThrow(/before scheduled/i);

    // Late report: 24 hours + 1 second after scheduled end
    const lateTime = new Date(booking.endAt.getTime() + 24 * 3600 * 1000 + 1000);
    await expect(
      bookingsService.reportBookingOutcome(
        pitchOwnerId,
        booking.id,
        {
          outcomes: [
            { teamId: challengerTeamId, type: "COMPLETED" },
            { teamId: opponentTeamId, type: "COMPLETED" },
          ],
        },
        lateTime,
      ),
    ).rejects.toThrow(/window has closed/i);
  });

  it("4. rejects reports by users who are not the pitch owner with 403 Forbidden", async () => {
    const booking = await createTestBooking();
    const reportTime = new Date(booking.endAt.getTime() + 3600 * 1000);

    // Opponent captain attempts to report
    await expect(
      bookingsService.reportBookingOutcome(
        opponentCaptainId,
        booking.id,
        {
          outcomes: [
            { teamId: challengerTeamId, type: "COMPLETED" },
            { teamId: opponentTeamId, type: "COMPLETED" },
          ],
        },
        reportTime,
      ),
    ).rejects.toThrow(/pitch owner/i);

    // Random user attempts to report
    await expect(
      bookingsService.reportBookingOutcome(
        otherUserId,
        booking.id,
        {
          outcomes: [
            { teamId: challengerTeamId, type: "COMPLETED" },
            { teamId: opponentTeamId, type: "COMPLETED" },
          ],
        },
        reportTime,
      ),
    ).rejects.toThrow(/pitch owner/i);
  });

  it("5. idempotent retry returns existing report while changed payload conflicts (409)", async () => {
    const booking = await createTestBooking();
    const reportTime = new Date(booking.endAt.getTime() + 2 * 3600 * 1000);

    const initialPayload = {
      notes: "Clean competitive match.",
      outcomes: [
        { teamId: challengerTeamId, type: "COMPLETED" as const },
        { teamId: opponentTeamId, type: "COMPLETED" as const },
      ],
    };

    const firstReport = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      booking.id,
      initialPayload,
      reportTime,
    );
    createdReportIds.push(firstReport.id);

    // 5a. Identical retry: succeeds and returns the same report ID and outcomes
    const retryReport = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      booking.id,
      initialPayload,
      new Date(reportTime.getTime() + 3000),
    );
    expect(retryReport.id).toBe(firstReport.id);
    expect(retryReport.teamOutcomes).toHaveLength(2);

    // 5b. Changed payload (different outcomes): throws 409 conflict
    const changedPayload = {
      notes: "Clean competitive match.",
      outcomes: [
        { teamId: challengerTeamId, type: "COMPLETED" as const },
        { teamId: opponentTeamId, type: "NO_SHOW" as const },
      ],
    };
    await expect(
      bookingsService.reportBookingOutcome(
        pitchOwnerId,
        booking.id,
        changedPayload,
        new Date(reportTime.getTime() + 5000),
      ),
    ).rejects.toThrow(HttpError);

    // 5c. Changed payload (different notes): throws 409 conflict
    const changedNotesPayload = {
      notes: "Different note than before.",
      outcomes: [
        { teamId: challengerTeamId, type: "COMPLETED" as const },
        { teamId: opponentTeamId, type: "COMPLETED" as const },
      ],
    };
    await expect(
      bookingsService.reportBookingOutcome(
        pitchOwnerId,
        booking.id,
        changedNotesPayload,
        new Date(reportTime.getTime() + 6000),
      ),
    ).rejects.toThrow(HttpError);
  });

  it("6. validates late CANCELLED_BY_TEAM booking requires LATE_CANCELLATION for responsible team and COMPLETED for other", async () => {
    const booking = await createTestBooking({
      status: "CANCELLED_BY_TEAM",
      cancelledAt: new Date(slotStart.getTime() + 6 * 86400000 - 2 * 3600 * 1000), // 2 hours before -> late
      cancelledByUserId: opponentCaptainId,
      responsibleTeamId: opponentTeamId,
      isLateCancellation: true,
      cancellationReason: "Injuries",
    });

    const reportTime = new Date(booking.endAt.getTime() + 3600 * 1000);

    // Invalid: inverted outcomes (challenger as late cancellation, opponent as completed)
    await expect(
      bookingsService.reportBookingOutcome(
        pitchOwnerId,
        booking.id,
        {
          outcomes: [
            { teamId: challengerTeamId, type: "LATE_CANCELLATION" },
            { teamId: opponentTeamId, type: "COMPLETED" },
          ],
        },
        reportTime,
      ),
    ).rejects.toThrow(HttpError);

    // Valid: opponent is LATE_CANCELLATION, challenger is COMPLETED
    const report = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      booking.id,
      {
        notes: "Opponent team cancelled 2 hours before kickoff.",
        outcomes: [
          { teamId: challengerTeamId, type: "COMPLETED" },
          { teamId: opponentTeamId, type: "LATE_CANCELLATION" },
        ],
      },
      reportTime,
    );

    createdReportIds.push(report.id);
    expect(report.teamOutcomes).toHaveLength(2);

    const opponentOut = report.teamOutcomes?.find((o) => o.teamId === opponentTeamId);
    const challengerOut = report.teamOutcomes?.find((o) => o.teamId === challengerTeamId);

    expect(opponentOut?.type).toBe("LATE_CANCELLATION");
    expect(challengerOut?.type).toBe("COMPLETED");

    // Booking cancellation metadata is preserved as immutable evidence
    const reloaded = await prisma.booking.findUnique({ where: { id: booking.id } });
    expect(reloaded?.cancelledByUserId).toBe(opponentCaptainId);
    expect(reloaded?.responsibleTeamId).toBe(opponentTeamId);
    expect(reloaded?.isLateCancellation).toBe(true);
  });

  it("7. rejects outcome reporting for early team cancellation", async () => {
    const booking = await createTestBooking({
      status: "CANCELLED_BY_TEAM",
      cancelledAt: new Date(slotStart.getTime() + 7 * 86400000 - 24 * 3600 * 1000), // 24 hours before -> early
      cancelledByUserId: opponentCaptainId,
      responsibleTeamId: opponentTeamId,
      isLateCancellation: false,
      cancellationReason: "Early reschedule",
    });

    const reportTime = new Date(booking.endAt.getTime() + 3600 * 1000);

    await expect(
      bookingsService.reportBookingOutcome(
        pitchOwnerId,
        booking.id,
        {
          outcomes: [
            { teamId: challengerTeamId, type: "COMPLETED" },
            { teamId: opponentTeamId, type: "LATE_CANCELLATION" },
          ],
        },
        reportTime,
      ),
    ).rejects.toThrow(/Early team cancellations/i);
  });
});
