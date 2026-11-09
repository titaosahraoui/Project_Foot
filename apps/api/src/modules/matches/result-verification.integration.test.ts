/**
 * Integration tests for verifyMatchResult, the one path to a Verified Result (#89).
 */

import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../../lib/prisma";
import { withTransaction } from "../../lib/transaction";
import * as bookingsService from "../bookings/bookings.service";
import * as repo from "./matches.repository";
import * as matchesService from "./matches.service";
import { verifyMatchResult } from "./result-verification";

type Method = "UNANIMOUS" | "MAJORITY" | "CAPTAINS_AGREED" | "ADMIN_RESOLVED";

describe("verifyMatchResult (integration - #89)", { timeout: 90000 }, () => {
  const runId = randomUUID().slice(0, 8);
  let pitchOwnerId: string;
  let homeCaptainId: string;
  let awayCaptainId: string;
  let homeTeamId: string;
  let awayTeamId: string;
  let pitchId: string;
  let slot = 1;

  async function createMatch(outcomes: "COMPLETED" | "NO_SHOW" | "NONE" = "COMPLETED") {
    const start = new Date(Date.now() - slot++ * 2 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 90 * 60 * 1000);
    const availability = (teamId: string, createdById: string) =>
      prisma.teamAvailability.create({
        data: {
          teamId,
          createdById,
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
    const [hAvail, aAvail] = await Promise.all([
      availability(homeTeamId, homeCaptainId),
      availability(awayTeamId, awayCaptainId),
    ]);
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
    const match = await matchesService.scheduleFromConfirmedBooking({
      bookingId: booking.id,
      homeTeamId,
      awayTeamId,
      pitchOwnerId,
      startAt: start,
      endAt: end,
      format: "FIVE_A_SIDE",
    });
    await prisma.match.update({ where: { id: match.id }, data: { status: "AWAITING_RESULTS" } });

    if (outcomes !== "NONE") {
      const reportTime = new Date(end.getTime() + 1000);
      const report = await bookingsService.reportBookingOutcome(
        pitchOwnerId,
        booking.id,
        {
          outcomes: [
            { teamId: homeTeamId, type: outcomes },
            { teamId: awayTeamId, type: outcomes },
          ],
        },
        reportTime,
      );
      const acceptAt = new Date(reportTime.getTime() + 2000);
      const home = report.teamOutcomes?.find((o) => o.teamId === homeTeamId);
      const away = report.teamOutcomes?.find((o) => o.teamId === awayTeamId);
      await Promise.all([
        bookingsService.acceptTeamOutcome(homeCaptainId, home!.id, acceptAt),
        bookingsService.acceptTeamOutcome(awayCaptainId, away!.id, acceptAt),
      ]);
    }
    return match.id;
  }

  const verify = (
    matchId: string,
    method: Method,
    score = { homeScore: 2, awayScore: 1 },
  ) =>
    withTransaction(async (tx) => {
      const match = (await repo.findMatchWithConsensus(matchId, tx))!;
      return verifyMatchResult(
        {
          match,
          score,
          method,
          verifiedById: method === "ADMIN_RESOLVED" ? pitchOwnerId : null,
          now: new Date(),
        },
        tx,
      );
    });

  const histories = (matchId: string) => prisma.ratingHistory.count({ where: { matchId } });

  beforeAll(async () => {
    const mkUser = (tag: string, role: "PITCH_OWNER" | "PLAYER") =>
      prisma.user.create({
        data: {
          email: `${tag}_rv_${runId}@example.com`,
          passwordHash: "password123",
          displayName: `RV ${tag}`,
          roles: [role],
        },
      });
    const [owner, hCap, aCap] = await Promise.all([
      mkUser("owner", "PITCH_OWNER"),
      mkUser("home", "PLAYER"),
      mkUser("away", "PLAYER"),
    ]);
    pitchOwnerId = owner.id;
    homeCaptainId = hCap.id;
    awayCaptainId = aCap.id;

    const mkTeam = (name: string, captainId: string) =>
      prisma.team.create({
        data: {
          name: `${name} RV ${runId}`,
          members: { create: [{ userId: captainId, role: "CAPTAIN", status: "ACTIVE" }] },
          rating: { create: { rating: 1200, matchesPlayed: 0, wins: 0, draws: 0, losses: 0 } },
        },
      });
    const [home, away] = await Promise.all([
      mkTeam("Home", homeCaptainId),
      mkTeam("Away", awayCaptainId),
    ]);
    homeTeamId = home.id;
    awayTeamId = away.id;

    const pitch = await prisma.pitch.create({
      data: {
        name: `Pitch RV ${runId}`,
        ownerId: pitchOwnerId,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        address: "1 Stadium Road",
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

  it.each<Method>(["UNANIMOUS", "MAJORITY", "CAPTAINS_AGREED", "ADMIN_RESOLVED"])(
    "%s: creates the MatchResult, sets VERIFIED, applies Elo once",
    async (method) => {
      const matchId = await createMatch();
      const out = await verify(matchId, method);
      expect(out.outcome).toBe("VERIFIED");

      const match = await prisma.match.findUnique({ where: { id: matchId }, include: { result: true } });
      expect(match?.status).toBe("VERIFIED");
      expect(match?.result).toMatchObject({
        homeScore: 2,
        awayScore: 1,
        verificationMethod: method,
        verifiedById: method === "ADMIN_RESOLVED" ? pitchOwnerId : null,
      });
      expect(match?.result?.ratingAppliedAt).not.toBeNull();
      expect(await histories(matchId)).toBe(2);
    },
  );

  it("closes an OPEN consensus window", async () => {
    const matchId = await createMatch();
    await prisma.matchConsensusWindow.create({
      data: {
        matchId,
        proposedHomeScore: 2,
        proposedAwayScore: 1,
        opensAt: new Date(),
        closesAt: new Date(Date.now() + 86400000),
        status: "OPEN",
      },
    });
    await verify(matchId, "CAPTAINS_AGREED");
    const window = await prisma.matchConsensusWindow.findUnique({ where: { matchId } });
    expect(window?.status).toBe("VERIFIED");
  });

  it("ADMIN_RESOLVED skips the Booking outcome gate", async () => {
    const matchId = await createMatch("NO_SHOW");
    expect((await verify(matchId, "ADMIN_RESOLVED")).outcome).toBe("VERIFIED");
  });

  it("returns GATE_PENDING and changes nothing while Booking outcomes are pending", async () => {
    const matchId = await createMatch("NONE");
    expect((await verify(matchId, "UNANIMOUS")).outcome).toBe("GATE_PENDING");

    const match = await prisma.match.findUnique({ where: { id: matchId }, include: { result: true } });
    expect(match?.status).toBe("AWAITING_RESULTS");
    expect(match?.result).toBeNull();
    expect(await histories(matchId)).toBe(0);
  });

  it("turns OUTCOME_CONFLICT into a system dispute with a result.disputed event", async () => {
    const matchId = await createMatch("NO_SHOW");
    await prisma.matchConsensusWindow.create({
      data: {
        matchId,
        proposedHomeScore: 2,
        proposedAwayScore: 1,
        opensAt: new Date(),
        closesAt: new Date(Date.now() + 86400000),
        status: "OPEN",
      },
    });

    const out = await verify(matchId, "MAJORITY");
    expect(out.outcome).toBe("DISPUTED");

    const match = await prisma.match.findUnique({
      where: { id: matchId },
      include: { result: true, resultDisputes: true, consensusWindow: true },
    });
    expect(match?.status).toBe("DISPUTED");
    expect(match?.result).toBeNull();
    expect(match?.consensusWindow?.status).toBe("DISPUTED");
    expect(match?.resultDisputes).toHaveLength(1);
    expect(match?.resultDisputes[0]?.reason).toContain("NO_SHOW");
    expect(await histories(matchId)).toBe(0);

    const event = await prisma.notificationOutbox.findUnique({
      where: { eventKey: `result:disputed:${matchId}` },
    });
    expect(event?.eventType).toBe("result.disputed");
  });

  it("rejects an existing MatchResult with a different score (409)", async () => {
    const matchId = await createMatch();
    await verify(matchId, "UNANIMOUS", { homeScore: 2, awayScore: 1 });

    await expect(verify(matchId, "ADMIN_RESOLVED", { homeScore: 0, awayScore: 5 })).rejects.toMatchObject({
      status: 409,
      code: "STATE_CONFLICT",
    });
    const result = await prisma.matchResult.findUnique({ where: { matchId } });
    expect(result).toMatchObject({ homeScore: 2, awayScore: 1, verificationMethod: "UNANIMOUS" });
  });

  it("called twice: one MatchResult, one rating change", async () => {
    const matchId = await createMatch();
    await verify(matchId, "UNANIMOUS");
    const rating = await prisma.teamRating.findUnique({ where: { teamId: homeTeamId } });

    expect((await verify(matchId, "UNANIMOUS")).outcome).toBe("VERIFIED");

    expect(await prisma.matchResult.count({ where: { matchId } })).toBe(1);
    expect(await histories(matchId)).toBe(2);
    expect((await prisma.teamRating.findUnique({ where: { teamId: homeTeamId } }))?.rating).toBe(
      rating?.rating,
    );
  });
});
