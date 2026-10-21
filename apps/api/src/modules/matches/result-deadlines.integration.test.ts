/**
 * Integration test suite for Match Result Consensus Deadlines (Milestone 11 - Task 04).
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import * as bookingsService from "../bookings/bookings.service";
import * as matchesService from "./matches.service";

describe("result consensus deadlines (integration - M11-T04)", { timeout: 90000 }, () => {
  const runId = randomUUID().slice(0, 8);
  const password = "password123";

  let pitchOwnerId: string;
  let homeCaptainId: string;
  let awayCaptainId: string;
  let homeTeamId: string;
  let awayTeamId: string;
  let pitchId: string;

  let testDayCounter = 1;

  async function createTestMatch(_suffix: string) {
    const day = testDayCounter++;
    const start = new Date(Date.UTC(2026, 10, day, 18, 0, 0, 0));
    const end = new Date(Date.UTC(2026, 10, day, 19, 30, 0, 0));
    const deadline48h = new Date(end.getTime() + 48 * 60 * 60 * 1000);

    const hAvail = await prisma.teamAvailability.create({
      data: {
        teamId: homeTeamId,
        createdById: homeCaptainId,
        startAt: start,
        endAt: end,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: start,
        status: "MATCHED",
      },
    });

    const aAvail = await prisma.teamAvailability.create({
      data: {
        teamId: awayTeamId,
        createdById: awayCaptainId,
        startAt: start,
        endAt: end,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: start,
        status: "MATCHED",
      },
    });

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        challengerAvailabilityId: hAvail.id,
        opponentAvailabilityId: aAvail.id,
        organizerUserId: homeCaptainId,
        format: "FIVE_A_SIDE",
        startAt: start,
        endAt: end,
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        responseDeadline: new Date(Date.now() + 86400000),
        bookingDeadline: new Date(Date.now() + 86400000),
        status: "ACCEPTED",
      },
    });

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: homeCaptainId,
        challengerTeamId: homeTeamId,
        opponentTeamId: awayTeamId,
        startAt: start,
        endAt: end,
        priceAmountMinor: 400000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: new Date(Date.now() + 86400000),
        confirmedAt: new Date(),
      },
    });

    const scheduledMatch = await matchesService.scheduleFromConfirmedBooking({
      bookingId: booking.id,
      homeTeamId,
      awayTeamId,
      pitchOwnerId,
      startAt: start,
      endAt: end,
      format: "FIVE_A_SIDE",
    });

    await prisma.match.update({
      where: { id: scheduledMatch.id },
      data: { status: "AWAITING_RESULTS" },
    });

    const reportTime = new Date(end.getTime() + 1000);
    const report = await bookingsService.reportBookingOutcome(
      pitchOwnerId,
      booking.id,
      {
        outcomes: [
          { teamId: homeTeamId, type: "COMPLETED" },
          { teamId: awayTeamId, type: "COMPLETED" },
        ],
      },
      reportTime,
    );
    const homeOutcome = report.teamOutcomes?.find((o) => o.teamId === homeTeamId);
    const awayOutcome = report.teamOutcomes?.find((o) => o.teamId === awayTeamId);
    if (homeOutcome && awayOutcome) {
      await Promise.all([
        bookingsService.acceptTeamOutcome(homeCaptainId, homeOutcome.id, new Date(reportTime.getTime() + 2000)),
        bookingsService.acceptTeamOutcome(awayCaptainId, awayOutcome.id, new Date(reportTime.getTime() + 2000)),
      ]);
    }

    return { booking, match: scheduledMatch, matchEnd: end, deadline48h };
  }

  beforeAll(async () => {
    const [pOwner, hCap, aCap] = await Promise.all([
      prisma.user.create({
        data: {
          email: `pOwner_d_${runId}@example.com`,
          passwordHash: password,
          displayName: "Deadline Pitch Owner",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `hCap_d_${runId}@example.com`,
          passwordHash: password,
          displayName: "Deadline Home Captain",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: `aCap_d_${runId}@example.com`,
          passwordHash: password,
          displayName: "Deadline Away Captain",
          roles: ["PLAYER"],
        },
      }),
    ]);

    pitchOwnerId = pOwner.id;
    homeCaptainId = hCap.id;
    awayCaptainId = aCap.id;

    const [homeTeam, awayTeam] = await Promise.all([
      prisma.team.create({
        data: {
          name: `Home Team D ${runId}`,
          members: {
            create: [{ userId: homeCaptainId, role: "CAPTAIN", status: "ACTIVE" }],
          },
          rating: {
            create: {
              rating: 1200,
              matchesPlayed: 5,
              wins: 3,
              draws: 1,
              losses: 1,
            },
          },
        },
      }),
      prisma.team.create({
        data: {
          name: `Away Team D ${runId}`,
          members: {
            create: [{ userId: awayCaptainId, role: "CAPTAIN", status: "ACTIVE" }],
          },
          rating: {
            create: {
              rating: 1150,
              matchesPlayed: 4,
              wins: 2,
              draws: 1,
              losses: 1,
            },
          },
        },
      }),
    ]);

    homeTeamId = homeTeam.id;
    awayTeamId = awayTeam.id;

    const pitch = await prisma.pitch.create({
      data: {
        name: `Camp Nou D ${runId}`,
        ownerId: pitchOwnerId,
        surface: "ARTIFICIAL_TURF",
        size: "FIVE_A_SIDE",
        priceAmountMinor: 400000,
        currency: "DZD",
        address: "123 Stadium Road",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
      },
    });

    pitchId = pitch.id;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { id: { in: [pitchOwnerId, homeCaptainId, awayCaptainId] } },
    });
  });

  it("1. processResultDeadlines verifies CAPTAINS_AGREED without majority window when matching captains with missing owner at exact 48h boundary", async () => {
    const { match, matchEnd, deadline48h } = await createTestMatch("captains-agreed");

    const submitTime = new Date(matchEnd.getTime() + 1000);
    // Home captain and Away captain submit matching 3 - 2 before deadline
    await matchesService.submitResult(
      homeCaptainId,
      match.id,
      { homeScore: 3, awayScore: 2 },
      undefined,
      submitTime,
    );
    await matchesService.submitResult(
      awayCaptainId,
      match.id,
      { homeScore: 3, awayScore: 2 },
      undefined,
      submitTime,
    );

    // 1ms before 48h deadline: not processed
    const beforeDeadline = new Date(deadline48h.getTime() - 1);
    await matchesService.processResultDeadlines(beforeDeadline);
    const matchBefore = await prisma.match.findUnique({
      where: { id: match.id },
      include: { result: true, consensusWindow: true },
    });
    expect(matchBefore?.status).toBe("AWAITING_RESULTS");
    expect(matchBefore?.result).toBeNull();
    expect(matchBefore?.consensusWindow).toBeNull();

    // Exactly at 48h deadline: processed!
    const result = await matchesService.processResultDeadlines(deadline48h);
    expect(result.verifiedCaptainsAgreedCount).toBeGreaterThanOrEqual(1);

    const matchAfter = await prisma.match.findUnique({
      where: { id: match.id },
      include: { result: true, consensusWindow: true },
    });
    expect(matchAfter?.status).toBe("VERIFIED");
    expect(matchAfter?.result).not.toBeNull();
    expect(matchAfter?.result?.verificationMethod).toBe("CAPTAINS_AGREED");
    expect(matchAfter?.result?.homeScore).toBe(3);
    expect(matchAfter?.result?.awayScore).toBe(2);
    expect(matchAfter?.consensusWindow).toBeNull();

    // Delayed replay check: running again does not fail or duplicate
    const replayResult = await matchesService.processResultDeadlines(
      new Date(deadline48h.getTime() + 2 * 60 * 60 * 1000),
    );
    expect(replayResult.processedCount).toBe(0);
  });

  it("2. processResultDeadlines creates 24-hour majority window and moves match to CONSENSUS_PENDING when Home and Owner agree and Away is missing", async () => {
    const { match, matchEnd, deadline48h } = await createTestMatch("majority-pending");

    const submitTime = new Date(matchEnd.getTime() + 1000);
    // Home captain and pitch owner submit 2 - 0
    await matchesService.submitResult(
      homeCaptainId,
      match.id,
      { homeScore: 2, awayScore: 0 },
      undefined,
      submitTime,
    );
    await matchesService.submitResult(
      pitchOwnerId,
      match.id,
      { homeScore: 2, awayScore: 0 },
      undefined,
      submitTime,
    );

    // Run processResultDeadlines at 48h
    await matchesService.processResultDeadlines(deadline48h);

    const matchAfter = await prisma.match.findUnique({
      where: { id: match.id },
      include: { result: true, consensusWindow: true },
    });

    expect(matchAfter?.status).toBe("CONSENSUS_PENDING");
    expect(matchAfter?.result).toBeNull();
    expect(matchAfter?.consensusWindow).not.toBeNull();
    expect(matchAfter?.consensusWindow?.proposedHomeScore).toBe(2);
    expect(matchAfter?.consensusWindow?.proposedAwayScore).toBe(0);
    expect(matchAfter?.consensusWindow?.status).toBe("OPEN");
    expect(matchAfter?.consensusWindow?.dissentingRole).toBeNull();

    const expectedClosesAt = new Date(deadline48h.getTime() + 24 * 60 * 60 * 1000);
    expect(matchAfter?.consensusWindow?.closesAt.getTime()).toBe(expectedClosesAt.getTime());

    // Finalize consensus windows at exact 24h closesAt verifies MAJORITY
    const windowClosesAt = matchAfter!.consensusWindow!.closesAt;
    // 1ms before window close: not finalized
    await matchesService.finalizeConsensusWindows(new Date(windowClosesAt.getTime() - 1));
    const winBefore = await prisma.matchConsensusWindow.findUnique({ where: { matchId: match.id } });
    expect(winBefore?.status).toBe("OPEN");

    // Exactly at window close: finalized to MAJORITY
    const finalizeRes = await matchesService.finalizeConsensusWindows(windowClosesAt);
    expect(finalizeRes.finalizedCount).toBeGreaterThanOrEqual(1);

    const matchFinalized = await prisma.match.findUnique({
      where: { id: match.id },
      include: { result: true, consensusWindow: true },
    });
    expect(matchFinalized?.status).toBe("VERIFIED");
    expect(matchFinalized?.consensusWindow?.status).toBe("VERIFIED");
    expect(matchFinalized?.result?.verificationMethod).toBe("MAJORITY");
    expect(matchFinalized?.result?.homeScore).toBe(2);
    expect(matchFinalized?.result?.awayScore).toBe(0);

    // Delayed replay check
    const replayFinalize = await matchesService.finalizeConsensusWindows(
      new Date(windowClosesAt.getTime() + 5 * 60 * 60 * 1000),
    );
    expect(replayFinalize.finalizedCount).toBe(0);
  });

  it("3. late third submission before close with matching score verifies UNANIMOUS and marks window VERIFIED", async () => {
    const { match, matchEnd, deadline48h } = await createTestMatch("late-unanimous");

    const submitTime = new Date(matchEnd.getTime() + 1000);
    // Home captain and pitch owner submit 4 - 1
    await matchesService.submitResult(
      homeCaptainId,
      match.id,
      { homeScore: 4, awayScore: 1 },
      undefined,
      submitTime,
    );
    await matchesService.submitResult(
      pitchOwnerId,
      match.id,
      { homeScore: 4, awayScore: 1 },
      undefined,
      submitTime,
    );

    // At 48h deadline, processResultDeadlines opens majority window
    await matchesService.processResultDeadlines(deadline48h);

    const matchWindow = await prisma.matchConsensusWindow.findUnique({ where: { matchId: match.id } });
    expect(matchWindow?.status).toBe("OPEN");

    // At 48h + 10h (before 72h close), Away captain submits matching score 4 - 1
    const lateSubmitTime = new Date(deadline48h.getTime() + 10 * 60 * 60 * 1000);
    const subRes = await matchesService.submitResult(
      awayCaptainId,
      match.id,
      { homeScore: 4, awayScore: 1 },
      undefined,
      lateSubmitTime,
    );

    expect(subRes.status).toBe("VERIFIED");
    const updatedMatch = await prisma.match.findUnique({
      where: { id: match.id },
      include: { result: true, consensusWindow: true },
    });
    expect(updatedMatch?.status).toBe("VERIFIED");
    expect(updatedMatch?.consensusWindow?.status).toBe("VERIFIED");
    expect(updatedMatch?.result?.verificationMethod).toBe("UNANIMOUS");
    expect(updatedMatch?.result?.homeScore).toBe(4);
    expect(updatedMatch?.result?.awayScore).toBe(1);
  });

  it("4. late third submission before close with dissenting score updates dissentingRole and keeps window OPEN without duplicates", async () => {
    const { match, matchEnd, deadline48h } = await createTestMatch("late-dissenting");

    const submitTime = new Date(matchEnd.getTime() + 1000);
    // Home captain and pitch owner submit 3 - 0
    await matchesService.submitResult(
      homeCaptainId,
      match.id,
      { homeScore: 3, awayScore: 0 },
      undefined,
      submitTime,
    );
    await matchesService.submitResult(
      pitchOwnerId,
      match.id,
      { homeScore: 3, awayScore: 0 },
      undefined,
      submitTime,
    );

    // At 48h deadline, opens majority window
    await matchesService.processResultDeadlines(deadline48h);

    // At 48h + 10h, Away captain submits dissenting score 1 - 1
    const lateSubmitTime = new Date(deadline48h.getTime() + 10 * 60 * 60 * 1000);
    const subRes = await matchesService.submitResult(
      awayCaptainId,
      match.id,
      { homeScore: 1, awayScore: 1 },
      undefined,
      lateSubmitTime,
    );

    expect(subRes.status).toBe("CONSENSUS_PENDING");
    const updatedMatch = await prisma.match.findUnique({
      where: { id: match.id },
      include: { result: true, consensusWindow: true },
    });
    expect(updatedMatch?.status).toBe("CONSENSUS_PENDING");
    expect(updatedMatch?.consensusWindow?.status).toBe("OPEN");
    expect(updatedMatch?.consensusWindow?.dissentingRole).toBe("AWAY_CAPTAIN");
    expect(updatedMatch?.result).toBeNull();

    // Verify there is strictly 1 window in DB (no duplicate)
    const windowCount = await prisma.matchConsensusWindow.count({ where: { matchId: match.id } });
    expect(windowCount).toBe(1);

    // Now finalize at window close (72h)
    const windowClosesAt = updatedMatch!.consensusWindow!.closesAt;
    await matchesService.finalizeConsensusWindows(windowClosesAt);

    const matchAfterFinalize = await prisma.match.findUnique({
      where: { id: match.id },
      include: { result: true, consensusWindow: true },
    });
    expect(matchAfterFinalize?.status).toBe("VERIFIED");
    expect(matchAfterFinalize?.consensusWindow?.status).toBe("VERIFIED");
    expect(matchAfterFinalize?.result?.verificationMethod).toBe("MAJORITY");
    expect(matchAfterFinalize?.result?.homeScore).toBe(3);
    expect(matchAfterFinalize?.result?.awayScore).toBe(0);
  });
});
