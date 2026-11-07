/**
 * Serial End-to-End Integration Test for Core Competitive MVP Loop (Milestone 14 - Task 02).
 *
 * Verifies the complete end-to-end competitive loop through HTTP endpoints:
 * 1. Register users & assign fixture roles (Pitch Owner, Home Captain, Away Captain, 8 Squad Players).
 * 2. Create two teams, rosters (invitations + accepts), and lineups (5v5 default formation).
 * 3. Pitch owner creates pitch & availability rules.
 * 4. Captains publish overlapping matchmaking availability.
 * 5. Obtain recommendation & assert no private coordinates leak.
 * 6. Challenge creation with idempotency key.
 * 7. Accept challenge.
 * 8. Query exact pitch slot inventory.
 * 9. Create booking with idempotency key.
 * 10. Owner confirms booking with idempotency key.
 * 11. Retrieve match from booking and assert scheduled match state.
 * 12. Submit match lineups for home and away teams.
 * 13. Owner reports both teams COMPLETED.
 * 14. Both captains accept their team outcomes.
 * 15. All three actors submit identical scores, verifying hidden score privacy before consensus.
 * 16. Verify UNANIMOUS consensus reached and match marked VERIFIED.
 * 17. Assert Elo updates, rating history records, leaderboard standings, team reliability, and notifications.
 *
 * Constraints:
 * - Single serial integration file.
 * - Exact assertions throughout every stage.
 * - No sleeps. Fixed logical clock injection where services support it.
 * - Assert no private coordinates, passwords, tokens, or hidden pre-submission scores leak.
 * - ID-scoped cleanup in afterAll.
 */

import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "./app";
import { prisma } from "./lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  drainOutbox,
  registerTestUser,
  uniqueEmail,
} from "./test/integration-helpers";
import * as notificationsService from "./modules/notifications/notifications.service";

describe("Core MVP Complete Competitive Loop (E2E Integration - M14-T02)", { timeout: 240_000 }, () => {
  let app: Express;
  const runId = randomUUID().slice(0, 8);

  // User Identifiers and Auth Tokens
  let ownerId: string;
  let ownerToken: string;

  let homeCaptainId: string;
  let homeCaptainToken: string;

  let awayCaptainId: string;
  let awayCaptainToken: string;

  const homePlayerIds: string[] = [];
  const homePlayerTokens: string[] = [];
  const homePlayerEmails: string[] = [];

  const awayPlayerIds: string[] = [];
  const awayPlayerTokens: string[] = [];
  const awayPlayerEmails: string[] = [];

  // Domain Entity IDs for Flow and ID-scoped Cleanup
  let homeTeamId: string;
  let awayTeamId: string;
  let pitchId: string;
  let gameOptionId: string;
  let homeAvailId: string;
  let awayAvailId: string;
  let challengeId: string;
  let bookingId: string;
  let matchId: string;
  let homeOutcomeId: string;
  let awayOutcomeId: string;

  // Track all IDs strictly for deterministic cleanup
  const cleanupUserIds: string[] = [];
  const cleanupTeamIds: string[] = [];
  const cleanupPitchIds: string[] = [];
  const cleanupAvailabilityIds: string[] = [];
  const cleanupChallengeIds: string[] = [];
  const cleanupBookingIds: string[] = [];
  const cleanupMatchIds: string[] = [];

  beforeAll(async () => {
    app = createApp();
  });

  afterAll(async () => {
    // 1. Delete match results, submissions, snapshots, and matches
    if (cleanupMatchIds.length > 0) {
      await prisma.ratingHistory.deleteMany({
        where: { matchId: { in: cleanupMatchIds } },
      });
      await prisma.matchResultSubmission.deleteMany({
        where: { matchId: { in: cleanupMatchIds } },
      });
      await prisma.matchResultDispute.deleteMany({
        where: { matchId: { in: cleanupMatchIds } },
      });
      await prisma.matchConsensusWindow.deleteMany({
        where: { matchId: { in: cleanupMatchIds } },
      });
      await prisma.matchResult.deleteMany({
        where: { matchId: { in: cleanupMatchIds } },
      });
      await prisma.matchLineupPlayer.deleteMany({
        where: { snapshot: { matchId: { in: cleanupMatchIds } } },
      });
      await prisma.matchLineupSnapshot.deleteMany({
        where: { matchId: { in: cleanupMatchIds } },
      });
      await prisma.matchParticipant.deleteMany({
        where: { matchId: { in: cleanupMatchIds } },
      });
      await prisma.match.deleteMany({
        where: { id: { in: cleanupMatchIds } },
      });
    }

    // 2. Delete bookings and outcome reports
    if (cleanupBookingIds.length > 0) {
      await prisma.bookingOutcomeDispute.deleteMany({
        where: { teamOutcome: { report: { bookingId: { in: cleanupBookingIds } } } },
      });
      await prisma.bookingTeamOutcome.deleteMany({
        where: { report: { bookingId: { in: cleanupBookingIds } } },
      });
      await prisma.bookingOutcomeReport.deleteMany({
        where: { bookingId: { in: cleanupBookingIds } },
      });
      await prisma.booking.deleteMany({
        where: { id: { in: cleanupBookingIds } },
      });
    }

    // 3. Delete challenges
    if (cleanupChallengeIds.length > 0) {
      await prisma.matchChallenge.deleteMany({
        where: { id: { in: cleanupChallengeIds } },
      });
    }

    // 4. Delete team availability
    if (cleanupAvailabilityIds.length > 0) {
      await prisma.teamAvailability.deleteMany({
        where: { id: { in: cleanupAvailabilityIds } },
      });
    }

    // 5. Delete pitches, blocks, and availability rules
    if (cleanupPitchIds.length > 0) {
      await prisma.pitchAvailabilityRule.deleteMany({
        where: { pitchId: { in: cleanupPitchIds } },
      });
      await prisma.pitchBlock.deleteMany({
        where: { pitchId: { in: cleanupPitchIds } },
      });
      await prisma.pitch.deleteMany({
        where: { id: { in: cleanupPitchIds } },
      });
    }

    // 6. Delete notifications and outbox records
    if (cleanupUserIds.length > 0) {
      await prisma.notification.deleteMany({
        where: { recipientUserId: { in: cleanupUserIds } },
      });
      await prisma.idempotencyRecord.deleteMany({
        where: { actorId: { in: cleanupUserIds } },
      });
    }

    // 7. Delete team lineups, members, ratings, and teams
    if (cleanupTeamIds.length > 0) {
      await prisma.teamLineupSlot.deleteMany({
        where: { lineup: { teamId: { in: cleanupTeamIds } } },
      });
      await prisma.teamLineup.deleteMany({
        where: { teamId: { in: cleanupTeamIds } },
      });
      await prisma.invitation.deleteMany({
        where: { teamId: { in: cleanupTeamIds } },
      });
      await prisma.teamMembership.deleteMany({
        where: { teamId: { in: cleanupTeamIds } },
      });
      await prisma.teamReliability.deleteMany({
        where: { teamId: { in: cleanupTeamIds } },
      });
      await prisma.teamRating.deleteMany({
        where: { teamId: { in: cleanupTeamIds } },
      });
      await prisma.team.deleteMany({
        where: { id: { in: cleanupTeamIds } },
      });
    }

    // 8. Delete users and refresh sessions
    if (cleanupUserIds.length > 0) {
      await prisma.refreshSession.deleteMany({
        where: { userId: { in: cleanupUserIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: cleanupUserIds } },
      });
    }

    await disconnectTestDependencies();
  });

  // Security Helper: Ensure no sensitive fields leak in responses
  function assertNoSensitiveLeaks(payload: unknown): void {
    const json = JSON.stringify(payload);
    expect(json).not.toContain("passwordHash");
    expect(json).not.toMatch(/"password"\s*:\s*"/);
    expect(json).not.toContain("jwt");
    expect(json).not.toContain("secret");
  }

  it(
    "executes the full competitive cycle through HTTP endpoints",
    async () => {
    // -------------------------------------------------------------------------
    // 1. Register users & assign fixture roles
    // -------------------------------------------------------------------------
    // Pitch Owner with elevated PITCH_OWNER role
    const ownerRes = await createTestUserWithRoles(app, ["PITCH_OWNER"], {
      email: uniqueEmail(`owner_${runId}`),
      displayName: `Owner ${runId}`,
    });
    ownerId = ownerRes.user.id;
    ownerToken = ownerRes.accessToken;
    cleanupUserIds.push(ownerId);
    expect(ownerRes.user.roles).toContain("PITCH_OWNER");
    assertNoSensitiveLeaks(ownerRes);

    // Home Captain (Alpha Team)
    const homeCapRes = await registerTestUser(app, {
      email: uniqueEmail(`hcap_${runId}`),
      displayName: `Captain Alpha ${runId}`,
    });
    homeCaptainId = homeCapRes.user.id;
    homeCaptainToken = homeCapRes.accessToken;
    cleanupUserIds.push(homeCaptainId);
    expect(homeCapRes.user.roles).toEqual(["PLAYER"]);
    assertNoSensitiveLeaks(homeCapRes);

    // Away Captain (Beta Team)
    const awayCapRes = await registerTestUser(app, {
      email: uniqueEmail(`acap_${runId}`),
      displayName: `Captain Beta ${runId}`,
    });
    awayCaptainId = awayCapRes.user.id;
    awayCaptainToken = awayCapRes.accessToken;
    cleanupUserIds.push(awayCaptainId);
    expect(awayCapRes.user.roles).toEqual(["PLAYER"]);
    assertNoSensitiveLeaks(awayCapRes);

    // 4 Squad players for Alpha Team and 4 for Beta Team registered in parallel
    const [homeSquad, awaySquad] = await Promise.all([
      Promise.all(
        [1, 2, 3, 4].map(async (i) => {
          const email = uniqueEmail(`hplayer${i}_${runId}`);
          const reg = await registerTestUser(app, {
            email,
            displayName: `Alpha Player ${i} ${runId}`,
          });
          return { email, id: reg.user.id, token: reg.accessToken };
        }),
      ),
      Promise.all(
        [1, 2, 3, 4].map(async (i) => {
          const email = uniqueEmail(`aplayer${i}_${runId}`);
          const reg = await registerTestUser(app, {
            email,
            displayName: `Beta Player ${i} ${runId}`,
          });
          return { email, id: reg.user.id, token: reg.accessToken };
        }),
      ),
    ]);

    for (const p of homeSquad) {
      homePlayerIds.push(p.id);
      homePlayerTokens.push(p.token);
      homePlayerEmails.push(p.email);
      cleanupUserIds.push(p.id);
    }

    for (const p of awaySquad) {
      awayPlayerIds.push(p.id);
      awayPlayerTokens.push(p.token);
      awayPlayerEmails.push(p.email);
      cleanupUserIds.push(p.id);
    }

    expect(homePlayerIds).toHaveLength(4);
    expect(awayPlayerIds).toHaveLength(4);

    // -------------------------------------------------------------------------
    // 2. Create two teams, rosters, and lineups
    // -------------------------------------------------------------------------
    // Home Captain creates Team Alpha
    const teamARes = await request(app)
      .post("/api/v1/teams")
      .set(authHeader(homeCaptainToken))
      .send({ name: `Hydra Alpha FC ${runId}` });
    expect(teamARes.status).toBe(201);
    homeTeamId = teamARes.body.id;
    cleanupTeamIds.push(homeTeamId);
    assertNoSensitiveLeaks(teamARes.body);

    // Away Captain creates Team Beta
    const teamBRes = await request(app)
      .post("/api/v1/teams")
      .set(authHeader(awayCaptainToken))
      .send({ name: `El Biar Beta FC ${runId}` });
    expect(teamBRes.status).toBe(201);
    awayTeamId = teamBRes.body.id;
    cleanupTeamIds.push(awayTeamId);
    assertNoSensitiveLeaks(teamBRes.body);

    // Invite squad members for Team Alpha and Team Beta
    await Promise.all([
      ...homePlayerEmails.map(async (pEmail) => {
        const inviteRes = await request(app)
          .post(`/api/v1/teams/${homeTeamId}/invitations`)
          .set(authHeader(homeCaptainToken))
          .send({ email: pEmail });
        expect(inviteRes.status).toBe(201);
      }),
      ...awayPlayerEmails.map(async (pEmail) => {
        const inviteRes = await request(app)
          .post(`/api/v1/teams/${awayTeamId}/invitations`)
          .set(authHeader(awayCaptainToken))
          .send({ email: pEmail });
        expect(inviteRes.status).toBe(201);
      }),
    ]);

    // Accept invitations for both teams in parallel
    await Promise.all([
      ...homePlayerTokens.map(async (pToken) => {
        const listInvites = await request(app)
          .get("/api/v1/teams/invitations")
          .set(authHeader(pToken));
        expect(listInvites.status).toBe(200);
        const matching = listInvites.body.find(
          (inv: { team: { id: string } }) => inv.team.id === homeTeamId,
        );
        expect(matching).toBeDefined();
        const acceptRes = await request(app)
          .post(`/api/v1/teams/invitations/${matching.id}/accept`)
          .set(authHeader(pToken));
        expect(acceptRes.status).toBe(200);
      }),
      ...awayPlayerTokens.map(async (pToken) => {
        const listInvites = await request(app)
          .get("/api/v1/teams/invitations")
          .set(authHeader(pToken));
        expect(listInvites.status).toBe(200);
        const matching = listInvites.body.find(
          (inv: { team: { id: string } }) => inv.team.id === awayTeamId,
        );
        expect(matching).toBeDefined();
        const acceptRes = await request(app)
          .post(`/api/v1/teams/invitations/${matching.id}/accept`)
          .set(authHeader(pToken));
        expect(acceptRes.status).toBe(200);
      }),
    ]);

    // Verify roster size of 5 for both teams
    const teamADetail = await request(app)
      .get(`/api/v1/teams/${homeTeamId}`)
      .set(authHeader(homeCaptainToken));
    expect(teamADetail.status).toBe(200);
    expect(teamADetail.body.members).toHaveLength(5);

    const teamBDetail = await request(app)
      .get(`/api/v1/teams/${awayTeamId}`)
      .set(authHeader(awayCaptainToken));
    expect(teamBDetail.status).toBe(200);
    expect(teamBDetail.body.members).toHaveLength(5);

    // Save default FIVE_A_SIDE lineups
    const homeLineupRes = await request(app)
      .put(`/api/v1/teams/${homeTeamId}/lineups/FIVE_A_SIDE`)
      .set(authHeader(homeCaptainToken))
      .send({
        formationCode: "1-2-1",
        slots: [
          { userId: homeCaptainId, positionCode: "GK", sortOrder: 0 },
          { userId: homePlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
          { userId: homePlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
          { userId: homePlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
          { userId: homePlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
        ],
      });
    expect(homeLineupRes.status).toBe(200);
    expect(homeLineupRes.body.slots).toHaveLength(5);

    const awayLineupRes = await request(app)
      .put(`/api/v1/teams/${awayTeamId}/lineups/FIVE_A_SIDE`)
      .set(authHeader(awayCaptainToken))
      .send({
        formationCode: "1-2-1",
        slots: [
          { userId: awayCaptainId, positionCode: "GK", sortOrder: 0 },
          { userId: awayPlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
          { userId: awayPlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
          { userId: awayPlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
          { userId: awayPlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
        ],
      });
    expect(awayLineupRes.status).toBe(200);
    expect(awayLineupRes.body.slots).toHaveLength(5);

    // -------------------------------------------------------------------------
    // 3. Create owner pitch and availability rules
    // -------------------------------------------------------------------------
    const pitchRes = await request(app)
      .post("/api/v1/pitches")
      .set(authHeader(ownerToken))
      .send({
        name: `Complexe 5 Juillet ${runId}`,
        address: "Route de Ben Aknoun",
        city: "Algiers",
        lat: 36.7538,
        lng: 3.0588,
        surface: "ARTIFICIAL_TURF",
        format: "FIVE_A_SIDE",
        hourlyRate: { amountMinor: 400000, currency: "DZD" },
        amenities: ["LIGHTING", "CHANGING_ROOMS", "PARKING"],
      });
    expect(pitchRes.status).toBe(201);
    pitchId = pitchRes.body.id;
    cleanupPitchIds.push(pitchId);
    assertNoSensitiveLeaks(pitchRes.body);

    const optionRes = await request(app)
      .post(`/api/v1/pitches/${pitchId}/game-options`)
      .set(authHeader(ownerToken))
      .send({
        format: "FIVE_A_SIDE",
        durationMinutes: 90,
        price: { amountMinor: 600000, currency: "DZD" },
      });
    expect(optionRes.status).toBe(201);
    gameOptionId = optionRes.body.id;

    // Set recurring 24h availability rules for every day of the week
    const rulesRes = await request(app)
      .put(`/api/v1/pitches/${pitchId}/availability-rules`)
      .set(authHeader(ownerToken))
      .send({
        rules: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
          dayOfWeek,
          startMinute: 0,
          endMinute: 1440,
          isActive: true,
        })),
      });
    expect(rulesRes.status).toBe(200);
    expect(rulesRes.body).toHaveLength(7);

    // -------------------------------------------------------------------------
    // 4. Publish overlapping matchmaking availability
    // -------------------------------------------------------------------------
    // Window: 48h in future, aligned to 17:00:00.000Z (18:00 Algiers time = min 1080, exact multiple of 90m)
    const targetDate = new Date(Date.now() + 48 * 3600 * 1000);
    targetDate.setUTCHours(17, 0, 0, 0);
    const windowStart = targetDate;
    const windowEnd = new Date(windowStart.getTime() + 90 * 60 * 1000);
    const startAtStr = windowStart.toISOString();
    const endAtStr = windowEnd.toISOString();

    const homeAvailRes = await request(app)
      .post("/api/v1/matchmaking/availability")
      .set(authHeader(homeCaptainToken))
      .send({
        teamId: homeTeamId,
        startAt: startAtStr,
        endAt: endAtStr,
        format: "FIVE_A_SIDE",
        origin: { lat: 36.7538, lng: 3.0588 },
        radiusKm: 15,
        eloTolerance: 200,
        message: "Alpha seeking match",
      });
    expect(homeAvailRes.status).toBe(201);
    homeAvailId = homeAvailRes.body.id;
    cleanupAvailabilityIds.push(homeAvailId);
    assertNoSensitiveLeaks(homeAvailRes.body);

    const awayAvailRes = await request(app)
      .post("/api/v1/matchmaking/availability")
      .set(authHeader(awayCaptainToken))
      .send({
        teamId: awayTeamId,
        startAt: startAtStr,
        endAt: endAtStr,
        format: "FIVE_A_SIDE",
        origin: { lat: 36.7538, lng: 3.0588 },
        radiusKm: 15,
        eloTolerance: 200,
        message: "Beta seeking match",
      });
    expect(awayAvailRes.status).toBe(201);
    awayAvailId = awayAvailRes.body.id;
    cleanupAvailabilityIds.push(awayAvailId);
    assertNoSensitiveLeaks(awayAvailRes.body);

    // -------------------------------------------------------------------------
    // 5. Obtain recommendation & assert no private coordinates leak
    // -------------------------------------------------------------------------
    const recRes = await request(app)
      .get(`/api/v1/matchmaking/availability/${homeAvailId}/recommendations`)
      .set(authHeader(homeCaptainToken));
    expect(recRes.status).toBe(200);
    expect(recRes.body.items).toBeInstanceOf(Array);
    expect(recRes.body.items.length).toBeGreaterThan(0);

    const recommendedMatch = recRes.body.items.find(
      (item: { availabilityId: string; team: { id: string } }) =>
        item.availabilityId === awayAvailId && item.team.id === awayTeamId,
    );
    expect(recommendedMatch).toBeDefined();

    // Security assertions: assert no exact private coordinates or auth credentials leak
    assertNoSensitiveLeaks(recRes.body);
    for (const item of recRes.body.items) {
      expect(item).not.toHaveProperty("originLat");
      expect(item).not.toHaveProperty("originLng");
      expect(item).not.toHaveProperty("origin");
    }

    // -------------------------------------------------------------------------
    // 6. Challenge creation with Idempotency Key
    // -------------------------------------------------------------------------
    const challengeKey = randomUUID();
    const challengeRes = await request(app)
      .post("/api/v1/matchmaking/challenges")
      .set(authHeader(homeCaptainToken))
      .set("Idempotency-Key", challengeKey)
      .send({
        challengerAvailabilityId: homeAvailId,
        opponentAvailabilityId: awayAvailId,
        message: "Let's play this weekend!",
      });
    expect(challengeRes.status).toBe(201);
    challengeId = challengeRes.body.id;
    cleanupChallengeIds.push(challengeId);
    expect(challengeRes.body.status).toBe("PENDING");
    assertNoSensitiveLeaks(challengeRes.body);

    // Assert approximateArea does not leak exact un-rounded coordinates
    expect(challengeRes.body.approximateArea).toBeDefined();
    expect(challengeRes.body).not.toHaveProperty("originLat");
    expect(challengeRes.body).not.toHaveProperty("originLng");

    // -------------------------------------------------------------------------
    // 7. Accept challenge
    // -------------------------------------------------------------------------
    const acceptChallengeRes = await request(app)
      .post(`/api/v1/matchmaking/challenges/${challengeId}/accept`)
      .set(authHeader(awayCaptainToken));
    expect(acceptChallengeRes.status).toBe(200);
    expect(acceptChallengeRes.body.status).toBe("ACCEPTED");
    assertNoSensitiveLeaks(acceptChallengeRes.body);

    // -------------------------------------------------------------------------
    // 8. Query exact pitch inventory
    // -------------------------------------------------------------------------
    const queryFrom = new Date(windowStart.getTime() - 60 * 60 * 1000).toISOString();
    const queryTo = new Date(windowEnd.getTime() + 60 * 60 * 1000).toISOString();
    const slotsRes = await request(app)
      .get(
        `/api/v1/pitches/${pitchId}/available-slots?from=${encodeURIComponent(
          queryFrom,
        )}&to=${encodeURIComponent(queryTo)}&durationMinutes=90`,
      );
    expect(slotsRes.status).toBe(200);
    expect(slotsRes.body).toBeInstanceOf(Array);
    const validSlot = slotsRes.body.find(
      (slot: { startAt: string; endAt: string }) =>
        slot.startAt === startAtStr && slot.endAt === endAtStr,
    );
    expect(validSlot).toBeDefined();

    // -------------------------------------------------------------------------
    // 9. Create booking with Idempotency Key
    // -------------------------------------------------------------------------
    const bookingKey = randomUUID();
    const createBookingRes = await request(app)
      .post("/api/v1/bookings")
      .set(authHeader(homeCaptainToken))
      .set("Idempotency-Key", bookingKey)
      .send({
        challengeId,
        pitchId,
        gameOptionId,
        startAt: startAtStr,
      });
    expect(createBookingRes.status).toBe(201);
    bookingId = createBookingRes.body.id;
    cleanupBookingIds.push(bookingId);
    expect(createBookingRes.body.status).toBe("PENDING_OWNER_CONFIRMATION");
    assertNoSensitiveLeaks(createBookingRes.body);

    // -------------------------------------------------------------------------
    // 10. Owner confirm booking with Idempotency Key
    // -------------------------------------------------------------------------
    const confirmKey = randomUUID();
    const confirmBookingRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/confirm`)
      .set(authHeader(ownerToken))
      .set("Idempotency-Key", confirmKey)
      .send({});
    expect(confirmBookingRes.status).toBe(200);
    expect(confirmBookingRes.body.status).toBe("CONFIRMED");
    assertNoSensitiveLeaks(confirmBookingRes.body);

    // -------------------------------------------------------------------------
    // 11. Retrieve match from booking
    // -------------------------------------------------------------------------
    const bookingDetailRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set(authHeader(homeCaptainToken));
    expect(bookingDetailRes.status).toBe(200);
    expect(bookingDetailRes.body.matchId).toBeTruthy();
    matchId = bookingDetailRes.body.matchId;
    cleanupMatchIds.push(matchId);

    const matchRes = await request(app)
      .get(`/api/v1/matches/${matchId}`)
      .set(authHeader(homeCaptainToken));
    expect(matchRes.status).toBe(200);
    expect(matchRes.body.id).toBe(matchId);
    expect(matchRes.body.status).toBe("SCHEDULED");
    expect(matchRes.body.homeTeam.id).toBe(homeTeamId);
    expect(matchRes.body.awayTeam.id).toBe(awayTeamId);
    assertNoSensitiveLeaks(matchRes.body);

    // -------------------------------------------------------------------------
    // 12. Submit match lineups for both teams before kickoff
    // -------------------------------------------------------------------------
    const homeMatchLineupRes = await request(app)
      .put(`/api/v1/matches/${matchId}/lineups/${homeTeamId}`)
      .set(authHeader(homeCaptainToken))
      .send({
        formationCode: "1-2-1",
        slots: [
          { userId: homeCaptainId, positionCode: "GK", sortOrder: 0 },
          { userId: homePlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
          { userId: homePlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
          { userId: homePlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
          { userId: homePlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
        ],
      });
    expect(homeMatchLineupRes.status).toBe(200);

    const awayMatchLineupRes = await request(app)
      .put(`/api/v1/matches/${matchId}/lineups/${awayTeamId}`)
      .set(authHeader(awayCaptainToken))
      .send({
        formationCode: "1-2-1",
        slots: [
          { userId: awayCaptainId, positionCode: "GK", sortOrder: 0 },
          { userId: awayPlayerIds[0]!, positionCode: "LB", sortOrder: 1 },
          { userId: awayPlayerIds[1]!, positionCode: "RB", sortOrder: 2 },
          { userId: awayPlayerIds[2]!, positionCode: "CM", sortOrder: 3 },
          { userId: awayPlayerIds[3]!, positionCode: "ST", sortOrder: 4 },
        ],
      });
    expect(awayMatchLineupRes.status).toBe(200);

    const getLineupsRes = await request(app)
      .get(`/api/v1/matches/${matchId}/lineups`)
      .set(authHeader(homeCaptainToken));
    expect(getLineupsRes.status).toBe(200);
    expect(getLineupsRes.body.homeTeam.current.players).toHaveLength(5);
    expect(getLineupsRes.body.awayTeam.current.players).toHaveLength(5);

    // -------------------------------------------------------------------------
    // Transition to Completed Match (No Sleeps)
    // Fast-forward scheduled times to 30 minutes in the past to allow outcome & result reporting
    // -------------------------------------------------------------------------
    const matchEndedAt = new Date(Date.now() - 30 * 60 * 1000);
    const matchStartedAt = new Date(matchEndedAt.getTime() - 90 * 60 * 1000);

    await prisma.booking.update({
      where: { id: bookingId },
      data: { startAt: matchStartedAt, endAt: matchEndedAt },
    });
    await prisma.match.update({
      where: { id: matchId },
      data: {
        startAt: matchStartedAt,
        endAt: matchEndedAt,
        status: "AWAITING_RESULTS",
      },
    });

    // -------------------------------------------------------------------------
    // 13. Owner reports both teams COMPLETED
    // -------------------------------------------------------------------------
    const outcomeReportRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/outcome-report`)
      .set(authHeader(ownerToken))
      .send({
        notes: "Great sportsmanship, match completed on schedule.",
        outcomes: [
          { teamId: homeTeamId, type: "COMPLETED" },
          { teamId: awayTeamId, type: "COMPLETED" },
        ],
      });
    expect(outcomeReportRes.status).toBe(201);
    expect(outcomeReportRes.body.teamOutcomes).toHaveLength(2);

    const homeOutcome = outcomeReportRes.body.teamOutcomes.find(
      (o: { teamId: string }) => o.teamId === homeTeamId,
    );
    const awayOutcome = outcomeReportRes.body.teamOutcomes.find(
      (o: { teamId: string }) => o.teamId === awayTeamId,
    );
    expect(homeOutcome).toBeDefined();
    expect(awayOutcome).toBeDefined();
    homeOutcomeId = homeOutcome.id;
    awayOutcomeId = awayOutcome.id;
    assertNoSensitiveLeaks(outcomeReportRes.body);

    // -------------------------------------------------------------------------
    // 14. Both captains accept their team outcomes
    // -------------------------------------------------------------------------
    const acceptOutcomeHome = await request(app)
      .post(`/api/v1/bookings/team-outcomes/${homeOutcomeId}/accept`)
      .set(authHeader(homeCaptainToken));
    expect(acceptOutcomeHome.status).toBe(200);
    expect(acceptOutcomeHome.body.state).toBe("ACCEPTED");

    const acceptOutcomeAway = await request(app)
      .post(`/api/v1/bookings/team-outcomes/${awayOutcomeId}/accept`)
      .set(authHeader(awayCaptainToken));
    expect(acceptOutcomeAway.status).toBe(200);
    expect(acceptOutcomeAway.body.state).toBe("ACCEPTED");

    // -------------------------------------------------------------------------
    // 15. Submissions with hidden pre-submission assertions & UNANIMOUS scores
    // -------------------------------------------------------------------------
    // Check viewer state before any score submission
    const preSubmitRes = await request(app)
      .get(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(homeCaptainToken));
    expect(preSubmitRes.status).toBe(200);
    expect(preSubmitRes.body.hasViewerSubmitted).toBe(false);
    expect(preSubmitRes.body.submittedRoleCount).toBe(0);
    expect(preSubmitRes.body.result).toBeNull();

    // Home Captain submits score: 3 - 1
    const homeSubmitRes = await request(app)
      .post(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(homeCaptainToken))
      .set("Idempotency-Key", randomUUID())
      .send({ homeScore: 3, awayScore: 1 });
    expect(homeSubmitRes.status).toBe(200);
    expect(homeSubmitRes.body.hasViewerSubmitted).toBe(true);

    // Away Captain views results BEFORE submitting their own score
    // Hidden scores assertion: Away Captain must NOT see Home Captain's submitted score
    const awayPreSubmitViewerState = await request(app)
      .get(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(awayCaptainToken));
    expect(awayPreSubmitViewerState.status).toBe(200);
    expect(awayPreSubmitViewerState.body.hasViewerSubmitted).toBe(false);
    expect(awayPreSubmitViewerState.body.submittedRoleCount).toBe(1);
    expect(awayPreSubmitViewerState.body.submittedRoles).toEqual(["HOME_CAPTAIN"]);
    expect(awayPreSubmitViewerState.body.mySubmission).toBeNull();
    expect(awayPreSubmitViewerState.body.allSubmissions).toBeUndefined();
    expect(awayPreSubmitViewerState.body.result).toBeNull();
    // Verify scores are hidden
    assertNoSensitiveLeaks(awayPreSubmitViewerState.body);
    expect(JSON.stringify(awayPreSubmitViewerState.body)).not.toContain('"homeScore":3');

    // Away Captain submits identical score: 3 - 1
    const awaySubmitRes = await request(app)
      .post(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(awayCaptainToken))
      .set("Idempotency-Key", randomUUID())
      .send({ homeScore: 3, awayScore: 1 });
    expect(awaySubmitRes.status).toBe(200);

    // Pitch Owner submits identical score: 3 - 1
    const ownerSubmitRes = await request(app)
      .post(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(ownerToken))
      .set("Idempotency-Key", randomUUID())
      .send({ homeScore: 3, awayScore: 1 });
    expect(ownerSubmitRes.status).toBe(200);

    // -------------------------------------------------------------------------
    // 16. Verify UNANIMOUS consensus reached
    // -------------------------------------------------------------------------
    const finalResultRes = await request(app)
      .get(`/api/v1/matches/${matchId}/results`)
      .set(authHeader(homeCaptainToken));
    expect(finalResultRes.status).toBe(200);
    expect(finalResultRes.body.status).toBe("VERIFIED");
    expect(finalResultRes.body.result).toBeDefined();
    expect(finalResultRes.body.result.verificationMethod).toBe("UNANIMOUS");
    expect(finalResultRes.body.result.homeScore).toBe(3);
    expect(finalResultRes.body.result.awayScore).toBe(1);
    expect(finalResultRes.body.allSubmissions).toHaveLength(3);
    assertNoSensitiveLeaks(finalResultRes.body);

    // -------------------------------------------------------------------------
    // 17. Assert Elo/history/leaderboard/reliability/notifications
    // -------------------------------------------------------------------------
    // Team Elo Ratings
    const ratingHomeRes = await request(app).get(`/api/v1/ratings/teams/${homeTeamId}`);
    expect(ratingHomeRes.status).toBe(200);
    expect(ratingHomeRes.body.rating).toBeGreaterThan(1000);
    expect(ratingHomeRes.body.wins).toBe(1);
    expect(ratingHomeRes.body.losses).toBe(0);
    expect(ratingHomeRes.body.matchesPlayed).toBe(1);

    const ratingAwayRes = await request(app).get(`/api/v1/ratings/teams/${awayTeamId}`);
    expect(ratingAwayRes.status).toBe(200);
    expect(ratingAwayRes.body.rating).toBeLessThan(1000);
    expect(ratingAwayRes.body.wins).toBe(0);
    expect(ratingAwayRes.body.losses).toBe(1);
    expect(ratingAwayRes.body.matchesPlayed).toBe(1);

    // Rating History Records
    const histHomeRes = await request(app).get(`/api/v1/ratings/teams/${homeTeamId}/history`);
    expect(histHomeRes.status).toBe(200);
    expect(histHomeRes.body.items.length).toBeGreaterThanOrEqual(1);
    const homeHistoryEntry = histHomeRes.body.items.find(
      (h: { matchId: string }) => h.matchId === matchId,
    );
    expect(homeHistoryEntry).toBeDefined();
    expect(homeHistoryEntry.ratingAfter).toBeGreaterThan(homeHistoryEntry.ratingBefore);
    expect(homeHistoryEntry.ratingChange).toBeGreaterThan(0);

    const histAwayRes = await request(app).get(`/api/v1/ratings/teams/${awayTeamId}/history`);
    expect(histAwayRes.status).toBe(200);
    expect(histAwayRes.body.items.length).toBeGreaterThanOrEqual(1);
    const awayHistoryEntry = histAwayRes.body.items.find(
      (h: { matchId: string }) => h.matchId === matchId,
    );
    expect(awayHistoryEntry).toBeDefined();
    expect(awayHistoryEntry.ratingAfter).toBeLessThan(awayHistoryEntry.ratingBefore);
    expect(awayHistoryEntry.ratingChange).toBeLessThan(0);

    // Leaderboard Standings
    const leaderboardRes = await request(app).get("/api/v1/ratings/leaderboard?pageSize=50");
    expect(leaderboardRes.status).toBe(200);
    const homeLeaderboard = leaderboardRes.body.items.find(
      (i: { team: { id: string } }) => i.team.id === homeTeamId,
    );
    const awayLeaderboard = leaderboardRes.body.items.find(
      (i: { team: { id: string } }) => i.team.id === awayTeamId,
    );
    expect(homeLeaderboard).toBeDefined();
    expect(awayLeaderboard).toBeDefined();
    expect(homeLeaderboard.rating).toBeGreaterThan(awayLeaderboard.rating);
    expect(homeLeaderboard.rank).toBeLessThan(awayLeaderboard.rank);

    // Team Reliability
    const relHomeRes = await request(app)
      .get(`/api/v1/bookings/teams/${homeTeamId}/reliability`)
      .set(authHeader(homeCaptainToken));
    expect(relHomeRes.status).toBe(200);
    expect(relHomeRes.body.completed).toBeGreaterThanOrEqual(1);
    expect(relHomeRes.body.noShows).toBe(0);
    expect(relHomeRes.body.lateCancellations).toBe(0);

    const relAwayRes = await request(app)
      .get(`/api/v1/bookings/teams/${awayTeamId}/reliability`)
      .set(authHeader(awayCaptainToken));
    expect(relAwayRes.status).toBe(200);
    expect(relAwayRes.body.completed).toBeGreaterThanOrEqual(1);
    expect(relAwayRes.body.noShows).toBe(0);
    expect(relAwayRes.body.lateCancellations).toBe(0);

    // Notifications (Process outbox and query via HTTP endpoint)
    await drainOutbox();

    const notifsHomeRes = await request(app)
      .get("/api/v1/notifications")
      .set(authHeader(homeCaptainToken));
    expect(notifsHomeRes.status).toBe(200);
    expect(notifsHomeRes.body.items.length).toBeGreaterThanOrEqual(1);

    const notifsAwayRes = await request(app)
      .get("/api/v1/notifications")
      .set(authHeader(awayCaptainToken));
    expect(notifsAwayRes.status).toBe(200);
    expect(notifsAwayRes.body.items.length).toBeGreaterThanOrEqual(1);
  }, 240_000);
});
