/**
 * Integration Test Suite for Competitive Standings, Ratings, History & Leaderboard (M12-T04)
 *
 * Verifies:
 * 1. GET /api/v1/ratings/teams/:teamId
 *    - Returns team rating summary (rating, W/D/L, matchesPlayed).
 *    - Returns 404 for non-existent team ID.
 *    - Returns initial rating for a newly created team with 0 matches.
 * 2. GET /api/v1/ratings/teams/:teamId/history
 *    - Newest first ordering.
 *    - Includes opponent summary (id, name, logoUrl).
 *    - Includes match summary (id, score, verificationMethod).
 *    - Includes before, change, and after rating values.
 *    - Supports pagination (page, pageSize, total, items).
 *    - Returns 404 for non-existent team ID.
 * 3. GET /api/v1/ratings/leaderboard?area=algiers&page=&pageSize=
 *    - Ranking and deterministic tie-breaking (rating desc, wins desc, team ID asc).
 *    - Correct 1-based sequential rank calculation across pages.
 *    - Zero-match exclusion (teams with 0 matches played omitted).
 *    - Archived team exclusion (inactive teams omitted).
 *    - One Leaderboard per city, by the Team's home city and never its position (Spec 19).
 *    - Pagination (page and pageSize).
 *    - Privacy: No personal credentials, emails, or member rosters leaked in public responses.
 *    - No N+1 repository calls: Uses bookingsService.getTeamReliabilityBatch exactly once.
 */

import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import { getTeam } from "../teams/teams.service";
import { getMatchDetail } from "../matches/matches.service";
import * as bookingsService from "../bookings/bookings.service";

describe("ratings and leaderboard competitive standings (integration - M12-T04)", { timeout: 60000 }, () => {
  let app: Express;
  const runId = randomUUID().slice(0, 8);

  let captainUserId: string;
  let pitchOwnerId: string;
  let pitchId: string;

  let teamAlphaId: string; // 1300 rating, 8 wins
  let teamBetaId: string;  // 1200 rating, 4 wins
  let teamGammaId: string; // 1200 rating, 2 wins
  let teamDeltaId: string; // 1200 rating, 2 wins (tied with Gamma, broken by ID)
  let teamZeroId: string;  // 1000 rating, 0 matches
  let teamArchivedId: string; // 1250 rating, ARCHIVED
  let teamOranId: string;  // 1400 rating, home city Oran

  let matchFixtureId: string;
  let bookingFixtureId: string;
  let challengeFixtureId: string;
  let availHomeId: string;
  let availAwayId: string;

  beforeAll(async () => {
    app = createApp();

    // 1. Users
    const captain = await prisma.user.create({
      data: {
        email: `captain-${runId}@example.test`,
        passwordHash: "hash-placeholder",
        displayName: `Captain ${runId}`,
        roles: ["PLAYER"],
        lat: 36.75,
        lng: 3.05,
      },
    });
    captainUserId = captain.id;

    const owner = await prisma.user.create({
      data: {
        email: `owner-${runId}@example.test`,
        passwordHash: "hash-placeholder",
        displayName: `Pitch Owner ${runId}`,
        roles: ["PITCH_OWNER"],
        lat: 36.75,
        lng: 3.05,
      },
    });
    pitchOwnerId = owner.id;

    // 2. Pitch
    const pitch = await prisma.pitch.create({
      data: {
        ownerId: pitchOwnerId,
        name: `Standings Arena ${runId}`,
        address: "Hydra, Algiers",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        currency: "DZD",
        isActive: true,
      },
    });
    pitchId = pitch.id;

    // 3. Teams setup
    // Team Alpha: 1300 rating, 10 matches, 8 wins, 1 draw, 1 loss (Algiers)
    const teamAlpha = await prisma.team.create({
      data: {
        name: `Alpha Hydra ${runId}`,
        lat: 36.75,
        lng: 3.05,
        status: "ACTIVE",
        members: { create: { userId: captainUserId, role: "CAPTAIN", status: "ACTIVE" } },
      },
    });
    teamAlphaId = teamAlpha.id;
    await prisma.teamRating.create({
      data: {
        teamId: teamAlphaId,
        rating: 1300,
        matchesPlayed: 10,
        wins: 8,
        draws: 1,
        losses: 1,
      },
    });

    // Team Beta: 1200 rating, 6 matches, 4 wins, 1 draw, 1 loss (Algiers)
    const teamBeta = await prisma.team.create({
      data: {
        name: `Beta ElBiar ${runId}`,
        lat: 36.76,
        lng: 3.04,
        status: "ACTIVE",
        members: { create: { userId: captainUserId, role: "CAPTAIN", status: "ACTIVE" } },
      },
    });
    teamBetaId = teamBeta.id;
    await prisma.teamRating.create({
      data: {
        teamId: teamBetaId,
        rating: 1200,
        matchesPlayed: 6,
        wins: 4,
        draws: 1,
        losses: 1,
      },
    });

    // Team Gamma: 1200 rating, 6 matches, 2 wins, 3 draws, 1 loss (Algiers)
    const teamGamma = await prisma.team.create({
      data: {
        name: `Gamma Kouba ${runId}`,
        lat: 36.73,
        lng: 3.08,
        status: "ACTIVE",
        members: { create: { userId: captainUserId, role: "CAPTAIN", status: "ACTIVE" } },
      },
    });
    teamGammaId = teamGamma.id;
    await prisma.teamRating.create({
      data: {
        teamId: teamGammaId,
        rating: 1200,
        matchesPlayed: 6,
        wins: 2,
        draws: 3,
        losses: 1,
      },
    });

    // Team Delta: 1200 rating, 6 matches, 2 wins, 3 draws, 1 loss (Algiers)
    const teamDelta = await prisma.team.create({
      data: {
        name: `Delta Birkhadem ${runId}`,
        lat: 36.71,
        lng: 3.05,
        status: "ACTIVE",
        members: { create: { userId: captainUserId, role: "CAPTAIN", status: "ACTIVE" } },
      },
    });
    teamDeltaId = teamDelta.id;
    await prisma.teamRating.create({
      data: {
        teamId: teamDeltaId,
        rating: 1200,
        matchesPlayed: 6,
        wins: 2,
        draws: 3,
        losses: 1,
      },
    });

    // Team Zero: 1000 rating, 0 matches played (Algiers) -> ZERO MATCHES
    const teamZero = await prisma.team.create({
      data: {
        name: `Zero FC ${runId}`,
        lat: 36.75,
        lng: 3.05,
        status: "ACTIVE",
        members: { create: { userId: captainUserId, role: "CAPTAIN", status: "ACTIVE" } },
      },
    });
    teamZeroId = teamZero.id;
    await prisma.teamRating.create({
      data: {
        teamId: teamZeroId,
        rating: 1000,
        matchesPlayed: 0,
        wins: 0,
        draws: 0,
        losses: 0,
      },
    });

    // Team Archived: 1250 rating, 5 matches, 4 wins, ARCHIVED status
    const teamArchived = await prisma.team.create({
      data: {
        name: `Archived FC ${runId}`,
        lat: 36.75,
        lng: 3.05,
        status: "ARCHIVED",
        members: { create: { userId: captainUserId, role: "CAPTAIN", status: "ACTIVE" } },
      },
    });
    teamArchivedId = teamArchived.id;
    await prisma.teamRating.create({
      data: {
        teamId: teamArchivedId,
        rating: 1250,
        matchesPlayed: 5,
        wins: 4,
        draws: 1,
        losses: 0,
      },
    });

    // Team Oran: 1400 rating, 8 matches, home city Oran
    const teamOran = await prisma.team.create({
      data: {
        name: `Oran Coastal ${runId}`,
        city: "ORAN",
        lat: 35.6971,
        lng: -0.6308,
        status: "ACTIVE",
        members: { create: { userId: captainUserId, role: "CAPTAIN", status: "ACTIVE" } },
      },
    });
    teamOranId = teamOran.id;
    await prisma.teamRating.create({
      data: {
        teamId: teamOranId,
        rating: 1400,
        matchesPlayed: 8,
        wins: 7,
        draws: 1,
        losses: 0,
      },
    });

    // 4. Team Reliability fixture for Alpha
    await prisma.teamReliability.create({
      data: {
        teamId: teamAlphaId,
        completed: 10,
        lateCancellations: 0,
        noShows: 0,
        resolvedCount: 10,
        earnedQuarterPoints: 40,
        percentage: 100,
      },
    });

    // 5. Match & RatingHistory fixtures for Alpha vs Beta
    const startAt = new Date(Date.UTC(2026, 9, 10, 18, 0, 0));
    const endAt = new Date(Date.UTC(2026, 9, 10, 19, 30, 0));

    const availHome = await prisma.teamAvailability.create({
      data: {
        teamId: teamAlphaId,
        createdById: captainUserId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: startAt,
        status: "MATCHED",
      },
    });
    availHomeId = availHome.id;

    const availAway = await prisma.teamAvailability.create({
      data: {
        teamId: teamBetaId,
        createdById: captainUserId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        eloTolerance: 150,
        expiresAt: startAt,
        status: "MATCHED",
      },
    });
    availAwayId = availAway.id;

    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: teamAlphaId,
        opponentTeamId: teamBetaId,
        challengerAvailabilityId: availHomeId,
        opponentAvailabilityId: availAwayId,
        organizerUserId: captainUserId,
        originLat: 36.75,
        originLng: 3.05,
        format: "FIVE_A_SIDE",
        startAt,
        endAt,
        radiusKm: 10,
        responseDeadline: startAt,
        bookingDeadline: startAt,
        status: "ACCEPTED",
      },
    });
    challengeFixtureId = challenge.id;

    const booking = await prisma.booking.create({
      data: {
        pitchId,
        challengeId: challenge.id,
        organizerUserId: captainUserId,
        challengerTeamId: teamAlphaId,
        opponentTeamId: teamBetaId,
        startAt,
        endAt,
        priceAmountMinor: 450000,
        currency: "DZD",
        status: "CONFIRMED",
        paymentStatus: "UNPAID",
        ownerResponseDeadline: startAt,
        confirmedAt: new Date(),
      },
    });
    bookingFixtureId = booking.id;

    const match = await prisma.match.create({
      data: {
        bookingId: booking.id,
        homeTeamId: teamAlphaId,
        awayTeamId: teamBetaId,
        homeCaptainId: captainUserId,
        awayCaptainId: captainUserId,
        pitchOwnerId,
        startAt,
        endAt,
        format: "FIVE_A_SIDE",
        status: "VERIFIED",
        result: {
          create: {
            homeScore: 3,
            awayScore: 1,
            verificationMethod: "UNANIMOUS",
            verifiedAt: new Date(),
            ratingAppliedAt: new Date(),
          },
        },
      },
    });
    matchFixtureId = match.id;

    // Create rating histories for match: Alpha (home win) and Beta (away loss)
    const earlierDate = new Date(Date.now() - 3600000);
    const laterDate = new Date();

    await prisma.ratingHistory.create({
      data: {
        teamId: teamAlphaId,
        opponentTeamId: teamBetaId,
        matchId: matchFixtureId,
        ratingBefore: 1284,
        expectedScore: 0.6401,
        actualScore: 1.0,
        ratingChange: 16,
        ratingAfter: 1300,
        createdAt: earlierDate,
      },
    });

    await prisma.ratingHistory.create({
      data: {
        teamId: teamBetaId,
        opponentTeamId: teamAlphaId,
        matchId: matchFixtureId,
        ratingBefore: 1216,
        expectedScore: 0.3599,
        actualScore: 0.0,
        ratingChange: -16,
        ratingAfter: 1200,
        createdAt: earlierDate,
      },
    });
  });

  afterAll(async () => {
    vi.restoreAllMocks();
    try {
      if (matchFixtureId) {
        await prisma.ratingHistory.deleteMany({ where: { matchId: matchFixtureId } });
        await prisma.matchResult.deleteMany({ where: { matchId: matchFixtureId } });
        await prisma.matchParticipant.deleteMany({ where: { matchId: matchFixtureId } });
        await prisma.match.deleteMany({ where: { id: matchFixtureId } });
      }
      if (bookingFixtureId) {
        await prisma.booking.deleteMany({ where: { id: bookingFixtureId } });
      }
      if (challengeFixtureId) {
        await prisma.matchChallenge.deleteMany({ where: { id: challengeFixtureId } });
      }
      if (availHomeId || availAwayId) {
        await prisma.teamAvailability.deleteMany({
          where: { id: { in: [availHomeId, availAwayId].filter(Boolean) } },
        });
      }

      const teamIds = [
        teamAlphaId,
        teamBetaId,
        teamGammaId,
        teamDeltaId,
        teamZeroId,
        teamArchivedId,
        teamOranId,
      ].filter(Boolean);

      if (teamIds.length > 0) {
        await prisma.teamReliability.deleteMany({ where: { teamId: { in: teamIds } } });
        await prisma.teamRating.deleteMany({ where: { teamId: { in: teamIds } } });
        await prisma.teamMembership.deleteMany({ where: { teamId: { in: teamIds } } });
        await prisma.team.deleteMany({ where: { id: { in: teamIds } } });
      }

      if (pitchId) {
        await prisma.pitch.deleteMany({ where: { id: pitchId } });
      }

      const userIds = [captainUserId, pitchOwnerId].filter(Boolean);
      if (userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } catch {
      // Best-effort cleanup
    }
  });

  // ---------------------------------------------------------------------------
  // 1. GET /api/v1/ratings/teams/:teamId
  // ---------------------------------------------------------------------------
  describe("GET /api/v1/ratings/teams/:teamId", () => {
    it("returns team rating summary with competitive record for an active team", async () => {
      const res = await request(app).get(`/api/v1/ratings/teams/${teamAlphaId}`);

      expect(res.status).toBe(200);
      expect(res.body.teamId).toBe(teamAlphaId);
      expect(res.body.rating).toBe(1300);
      expect(res.body.matchesPlayed).toBe(10);
      expect(res.body.wins).toBe(8);
      expect(res.body.draws).toBe(1);
      expect(res.body.losses).toBe(1);
    });

    it("returns initial 1000 rating for an existing team with 0 matches", async () => {
      const res = await request(app).get(`/api/v1/ratings/teams/${teamZeroId}`);

      expect(res.status).toBe(200);
      expect(res.body.teamId).toBe(teamZeroId);
      expect(res.body.rating).toBe(1000);
      expect(res.body.matchesPlayed).toBe(0);
      expect(res.body.wins).toBe(0);
      expect(res.body.draws).toBe(0);
      expect(res.body.losses).toBe(0);
    });

    it("returns 404 NOT_FOUND for a non-existent team ID", async () => {
      const nonExistentId = randomUUID();
      const res = await request(app).get(`/api/v1/ratings/teams/${nonExistentId}`);

      expect(res.status).toBe(404);
      expect(res.body.code).toBe("NOT_FOUND");
    });
  });

  describe("Spec 16 standings and match details", () => {
    it("returns null Rank for Unranked Teams and the same ranks and total as the Leaderboard", async () => {
      const leaderboard = await request(app).get("/api/v1/ratings/leaderboard");
      for (const teamId of [teamAlphaId, teamBetaId, teamGammaId, teamDeltaId, teamZeroId, teamArchivedId]) {
        const response = await request(app).get(`/api/v1/ratings/teams/${teamId}`);
        const row = leaderboard.body.items.find((entry: any) => entry.team.id === teamId);
        expect(response.body.rank).toBe(row?.rank ?? null);
        expect(response.body.rankedTeamsCount).toBe(leaderboard.body.total);
      }
    });

    it("returns the actual Rank beyond row 100", async () => {
      const ids = Array.from({ length: 101 }, () => randomUUID());
      try {
        await prisma.team.createMany({ data: ids.map(id => ({ id, name: id, status: "ACTIVE" })) });
        await prisma.teamRating.createMany({
          data: ids.map(teamId => ({ teamId, rating: 2000, matchesPlayed: 1, wins: 1 })),
        });
        const first = await request(app).get("/api/v1/ratings/leaderboard").query({ pageSize: 100 });
        expect(first.body.items.some((entry: any) => entry.team.id === teamAlphaId)).toBe(false);
        const second = await request(app).get("/api/v1/ratings/leaderboard").query({ page: 2, pageSize: 100 });
        const row = second.body.items.find((entry: any) => entry.team.id === teamAlphaId);
        const response = await request(app).get(`/api/v1/ratings/teams/${teamAlphaId}`);
        expect(row.rank).toBeGreaterThan(100);
        expect(response.body.rank).toBe(row.rank);
        expect(response.body.rankedTeamsCount).toBe(second.body.total);
      } finally {
        await prisma.teamRating.deleteMany({ where: { teamId: { in: ids } } });
        await prisma.team.deleteMany({ where: { id: { in: ids } } });
      }
    });

    it("sends both Teams' Elo changes only for verified matches", async () => {
      const detail = await getMatchDetail(captainUserId, ["PLAYER"], matchFixtureId);
      expect(detail.homeTeam).toMatchObject({ ratingBefore: 1284, ratingAfter: 1300, ratingChange: 16 });
      expect(detail.awayTeam).toMatchObject({ ratingBefore: 1216, ratingAfter: 1200, ratingChange: -16 });
      try {
        await prisma.match.update({ where: { id: matchFixtureId }, data: { status: "DISPUTED" } });
        const disputed = await getMatchDetail(captainUserId, ["PLAYER"], matchFixtureId);
        for (const team of [disputed.homeTeam, disputed.awayTeam]) {
          expect(team).not.toHaveProperty("ratingBefore");
          expect(team).not.toHaveProperty("ratingAfter");
          expect(team).not.toHaveProperty("ratingChange");
        }
      } finally {
        await prisma.match.update({ where: { id: matchFixtureId }, data: { status: "VERIFIED" } });
      }
    });

    it("counts only current verified Lineups, including after a Player leaves a Team", async () => {
      const player = await prisma.user.create({
        data: { email: `appearance-${runId}@example.test`, passwordHash: "hash-placeholder", displayName: "Player", roles: ["PLAYER"] },
      });
      const member = await prisma.teamMembership.create({
        data: { teamId: teamAlphaId, userId: player.id, role: "MEMBER", status: "ACTIVE" },
      });
      const card = async (teamId = teamAlphaId) =>
        (await getTeam(teamId)).members.find(m => m.userId === player.id);
      const snapshot = async (version: number, isCurrent: boolean, userId: string) =>
        prisma.matchLineupSnapshot.create({
          data: {
            matchId: matchFixtureId, teamId: teamAlphaId, formationCode: "1-2-1",
            submittedById: captainUserId, version, isCurrent,
            players: { create: { userId, displayName: "Player", positionCode: "GK", sortOrder: 0 } },
          },
        });
      try {
        expect(await card()).toMatchObject({ verifiedAppearances: 0 });
        const old = await snapshot(1, false, player.id);
        const replacement = await snapshot(2, true, captainUserId);
        expect(await card()).toMatchObject({ verifiedAppearances: 0 });
        await prisma.matchLineupSnapshot.update({ where: { id: replacement.id }, data: { isCurrent: false } });
        await prisma.matchLineupSnapshot.update({ where: { id: old.id }, data: { isCurrent: true } });
        expect(await card()).toMatchObject({ verifiedAppearances: 1 });
        for (const status of ["DISPUTED", "CANCELLED", "NO_SHOW"] as const) {
          await prisma.match.update({ where: { id: matchFixtureId }, data: { status } });
          expect(await card()).toMatchObject({ verifiedAppearances: 0 });
        }
        await prisma.matchResult.update({ where: { matchId: matchFixtureId }, data: { verificationMethod: "ADMIN_RESOLVED" } });
        await prisma.match.update({ where: { id: matchFixtureId }, data: { status: "VERIFIED" } });
        expect(await card()).toMatchObject({ verifiedAppearances: 1 });
        await prisma.teamMembership.update({ where: { id: member.id }, data: { status: "LEFT" } });
        await prisma.teamMembership.create({ data: { teamId: teamBetaId, userId: player.id, role: "MEMBER", status: "ACTIVE" } });
        expect(await card(teamBetaId)).toMatchObject({ verifiedAppearances: 1 });
      } finally {
        await prisma.matchLineupSnapshot.deleteMany({ where: { matchId: matchFixtureId } });
        await prisma.teamMembership.deleteMany({ where: { userId: player.id } });
        await prisma.user.delete({ where: { id: player.id } });
        await prisma.matchResult.update({ where: { matchId: matchFixtureId }, data: { verificationMethod: "UNANIMOUS" } });
        await prisma.match.update({ where: { id: matchFixtureId }, data: { status: "VERIFIED" } });
      }
    });
  });

  // ---------------------------------------------------------------------------
  // 2. GET /api/v1/ratings/teams/:teamId/history
  // ---------------------------------------------------------------------------
  describe("GET /api/v1/ratings/teams/:teamId/history", () => {
    it("returns newest-first rating history with opponent, match summary, and delta", async () => {
      const res = await request(app).get(`/api/v1/ratings/teams/${teamAlphaId}/history`);

      expect(res.status).toBe(200);
      expect(res.body.total).toBeGreaterThanOrEqual(1);
      expect(res.body.page).toBe(1);
      expect(res.body.pageSize).toBe(20);

      const entry = res.body.items.find((item: any) => item.matchId === matchFixtureId);
      expect(entry).toBeDefined();
      expect(entry.teamId).toBe(teamAlphaId);
      expect(entry.opponentTeamId).toBe(teamBetaId);
      expect(entry.ratingBefore).toBe(1284);
      expect(entry.ratingChange).toBe(16);
      expect(entry.ratingAfter).toBe(1300);
      expect(entry.expectedScore).toBeCloseTo(0.6401, 2);
      expect(entry.actualScore).toBe(1.0);

      // Opponent details
      expect(entry.opponent).toBeDefined();
      expect(entry.opponent.id).toBe(teamBetaId);
      expect(entry.opponent.name).toContain("Beta ElBiar");

      // Match details
      expect(entry.match).toBeDefined();
      expect(entry.match.id).toBe(matchFixtureId);
      expect(entry.match.homeScore).toBe(3);
      expect(entry.match.awayScore).toBe(1);
      expect(entry.match.verificationMethod).toBe("UNANIMOUS");
    });

    it("supports pagination on history", async () => {
      const res = await request(app)
        .get(`/api/v1/ratings/teams/${teamAlphaId}/history`)
        .query({ page: 1, pageSize: 1 });

      expect(res.status).toBe(200);
      expect(res.body.page).toBe(1);
      expect(res.body.pageSize).toBe(1);
      expect(res.body.items.length).toBeLessThanOrEqual(1);
    });

    it("returns 404 NOT_FOUND for history of a non-existent team", async () => {
      const nonExistentId = randomUUID();
      const res = await request(app).get(`/api/v1/ratings/teams/${nonExistentId}/history`);

      expect(res.status).toBe(404);
      expect(res.body.code).toBe("NOT_FOUND");
    });
  });

  // ---------------------------------------------------------------------------
  // 3. GET /api/v1/ratings/leaderboard
  // ---------------------------------------------------------------------------
  describe("GET /api/v1/ratings/leaderboard", () => {
    it("orders by rating desc, wins desc, team ID asc and resolves ties deterministically", async () => {
      const res = await request(app)
        .get("/api/v1/ratings/leaderboard")
        .query({ area: "algiers", pageSize: 50 });

      expect(res.status).toBe(200);
      expect(res.body.items).toBeDefined();

      const items: any[] = res.body.items;
      const ids = items.map((i) => i.team.id);

      // Verify all our test Algiers active teams with matches appear
      expect(ids).toContain(teamAlphaId);
      expect(ids).toContain(teamBetaId);
      expect(ids).toContain(teamGammaId);
      expect(ids).toContain(teamDeltaId);

      const alphaIdx = ids.indexOf(teamAlphaId);
      const betaIdx = ids.indexOf(teamBetaId);
      const gammaIdx = ids.indexOf(teamGammaId);
      const deltaIdx = ids.indexOf(teamDeltaId);

      // Alpha (1300) must rank ahead of Beta, Gamma, Delta (1200)
      expect(alphaIdx).toBeLessThan(betaIdx);
      expect(alphaIdx).toBeLessThan(gammaIdx);
      expect(alphaIdx).toBeLessThan(deltaIdx);

      // Beta (1200 rating, 4 wins) must rank ahead of Gamma and Delta (1200 rating, 2 wins)
      expect(betaIdx).toBeLessThan(gammaIdx);
      expect(betaIdx).toBeLessThan(deltaIdx);

      // Gamma and Delta: same rating (1200) and same wins (2).
      // Tie broken by team ID ascending:
      if (teamGammaId < teamDeltaId) {
        expect(gammaIdx).toBeLessThan(deltaIdx);
      } else {
        expect(deltaIdx).toBeLessThan(gammaIdx);
      }

      // Verify ranks are 1-based sequential
      items.forEach((item, idx) => {
        expect(item.rank).toBe(idx + 1);
      });
    });

    it("excludes zero-match teams from competitive standings", async () => {
      const res = await request(app)
        .get("/api/v1/ratings/leaderboard")
        .query({ area: "algiers", pageSize: 50 });

      expect(res.status).toBe(200);
      const ids = res.body.items.map((i: any) => i.team.id);
      expect(ids).not.toContain(teamZeroId);
    });

    it("excludes archived teams from competitive standings", async () => {
      const res = await request(app)
        .get("/api/v1/ratings/leaderboard")
        .query({ area: "algiers", pageSize: 50 });

      expect(res.status).toBe(200);
      const ids = res.body.items.map((i: any) => i.team.id);
      expect(ids).not.toContain(teamArchivedId);
    });

    it("paginates leaderboard and assigns correct sequential rank across pages", async () => {
      const resPage1 = await request(app)
        .get("/api/v1/ratings/leaderboard")
        .query({ area: "algiers", page: 1, pageSize: 2 });

      expect(resPage1.status).toBe(200);
      expect(resPage1.body.page).toBe(1);
      expect(resPage1.body.pageSize).toBe(2);
      expect(resPage1.body.items.length).toBe(2);
      expect(resPage1.body.items[0].rank).toBe(1);
      expect(resPage1.body.items[1].rank).toBe(2);

      const resPage2 = await request(app)
        .get("/api/v1/ratings/leaderboard")
        .query({ area: "algiers", page: 2, pageSize: 2 });

      expect(resPage2.status).toBe(200);
      expect(resPage2.body.page).toBe(2);
      expect(resPage2.body.pageSize).toBe(2);
      expect(resPage2.body.items.length).toBeGreaterThanOrEqual(1);
      expect(resPage2.body.items[0].rank).toBe(3);
      if (resPage2.body.items[1]) {
        expect(resPage2.body.items[1].rank).toBe(4);
      }
    });

    it("respects privacy: exposes only public team summary without members or personal credentials", async () => {
      const res = await request(app)
        .get("/api/v1/ratings/leaderboard")
        .query({ area: "algiers", pageSize: 10 });

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThan(0);

      const serialized = JSON.stringify(res.body);

      // Must never leak password hashes or tokens
      expect(serialized).not.toContain("passwordHash");
      expect(serialized).not.toContain("password123");

      // Must never leak member emails or personal user info
      expect(serialized).not.toContain(`captain-${runId}@example.test`);

      for (const entry of res.body.items) {
        expect(entry.team).toBeDefined();
        expect(entry.team.id).toBeDefined();
        expect(entry.team.name).toBeDefined();
        expect(entry.team.members).toBeUndefined(); // No roster or user cards in leaderboard
        expect(entry.team.email).toBeUndefined();
      }
    });

    it("prevents N+1 queries by retrieving team reliabilities in a single batch call", async () => {
      const batchSpy = vi.spyOn(bookingsService, "getTeamReliabilityBatch");
      const singleSpy = vi.spyOn(bookingsService, "getTeamReliabilitySummary");

      batchSpy.mockClear();
      singleSpy.mockClear();

      const res = await request(app)
        .get("/api/v1/ratings/leaderboard")
        .query({ area: "algiers", page: 1, pageSize: 10 });

      expect(res.status).toBe(200);
      expect(res.body.items.length).toBeGreaterThan(0);

      // Verify getTeamReliabilityBatch was called exactly once for the whole page
      expect(batchSpy).toHaveBeenCalledTimes(1);
      // Verify getTeamReliabilitySummary was not called individually per item
      expect(singleSpy).not.toHaveBeenCalled();

      // Verify that teamAlpha has populated reliability
      const alphaEntry = res.body.items.find((i: any) => i.team.id === teamAlphaId);
      expect(alphaEntry).toBeDefined();
      expect(alphaEntry.reliability).toBeDefined();
      expect(alphaEntry.reliability.label).toBe("RELIABLE");
      expect(alphaEntry.reliability.percentage).toBe(100);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. One Leaderboard per city (Spec 19, #286)
  // ---------------------------------------------------------------------------
  describe("a Leaderboard for each city", () => {
    const ORAN = { lat: 35.6971, lng: -0.6308 };
    const HYDRA = { lat: 36.75, lng: 3.05 };
    const name = (label: string) => `${label} ${runId}`;
    const teams = [
      { name: name("Oran no position"), city: "ORAN", rating: 1500, wins: 5 },
      { name: name("Oran in Algiers"), city: "ORAN", rating: 1450, wins: 5, ...HYDRA },
      { name: name("Blida in the old Algiers box"), city: "BLIDA", rating: 1500, wins: 5, lat: 36.47, lng: 2.83 },
      { name: name("Blida no position"), city: "BLIDA", rating: 1350, wins: 5 },
      { name: name("Blida Unranked"), city: "BLIDA", rating: 1000, wins: 0 },
      { name: name("Algiers no position"), city: "ALGIERS", rating: 1250, wins: 5 },
      { name: name("Algiers seen in Oran"), city: "ALGIERS", rating: 1240, wins: 5, ...ORAN },
    ] as const;
    const ids = new Map<string, string>();

    beforeAll(async () => {
      for (const { rating, wins, ...team } of teams) {
        const created = await prisma.team.create({
          data: { ...team, rating: { create: { rating, wins, matchesPlayed: wins } } },
        });
        ids.set(team.name, created.id);
      }
    });

    afterAll(async () => {
      await prisma.team.deleteMany({ where: { id: { in: [...ids.values()] } } });
    });

    const board = async (area?: string) => {
      const res = await request(app).get("/api/v1/ratings/leaderboard").query({ area, pageSize: 100 });
      expect(res.status).toBe(200);
      return res.body as { items: { rank: number; team: { id: string; name: string } }[]; total: number };
    };
    /** This run's Teams on a board, in order: another file's Teams may share the database. */
    const names = async (area?: string) =>
      (await board(area)).items.map((entry) => entry.team.name).filter((n) => n.endsWith(runId));

    const ALGIERS_ORDER = () => [
      name("Alpha Hydra"),
      name("Algiers no position"),
      name("Algiers seen in Oran"),
      name("Beta ElBiar"),
      ...[
        { id: teamGammaId, name: name("Gamma Kouba") },
        { id: teamDeltaId, name: name("Delta Birkhadem") },
      ]
        .sort((a, b) => (a.id < b.id ? -1 : 1))
        .map((team) => team.name),
    ];

    it("lists only the Teams whose home city it is, wherever their position says they are", async () => {
      expect(await names("algiers")).toEqual(ALGIERS_ORDER());
      expect(await names("blida")).toEqual([name("Blida in the old Algiers box"), name("Blida no position")]);
      expect(await names("oran")).toEqual([name("Oran no position"), name("Oran in Algiers"), name("Oran Coastal")]);
    });

    it("is the Algiers one when an older app names no area, or sends it empty", async () => {
      expect(await names()).toEqual(ALGIERS_ORDER());
      expect(await names("")).toEqual(ALGIERS_ORDER());
    });

    it("takes a city in any letter case, and has no Teams for a place it doesn't know", async () => {
      expect(await names("ORAN")).toEqual(await names("oran"));
      expect(await names(" Algiers ")).toEqual(ALGIERS_ORDER());
      expect(await board("paris")).toMatchObject({ items: [], total: 0 });
    });

    it("gives each Team its Rank and the number of ranked Teams in its own city, with the city", async () => {
      for (const city of ["ALGIERS", "BLIDA", "ORAN"] as const) {
        const { items, total } = await board(city);
        for (const team of teams.filter((t) => t.city === city)) {
          const id = ids.get(team.name)!;
          const res = await request(app).get(`/api/v1/ratings/teams/${id}`);
          expect(res.body).toMatchObject({
            city,
            rank: items.find((entry) => entry.team.id === id)?.rank ?? null,
            rankedTeamsCount: total,
          });
        }
      }
      const unranked = await request(app).get(`/api/v1/ratings/teams/${ids.get(name("Blida Unranked"))}`);
      expect(unranked.body.rank).toBeNull();
      const second = await request(app).get(`/api/v1/ratings/teams/${ids.get(name("Blida no position"))}`);
      expect(second.body.rank).toBeGreaterThan(1);
    });
  });
});
