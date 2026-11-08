import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { signAccessToken } from "../../lib/jwt";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  disconnectTestDependencies,
  uniqueEmail,
} from "../../test/integration-helpers";

const app = createApp();

describe("Owner Dashboard & Today API (integration - Spec 3.1 / Issue #26)", { timeout: 60000 }, () => {
  const runId = randomUUID();
  const password = "password123";

  let owner1Id: string;
  let owner1Token: string;
  let owner2Id: string;
  let owner2Token: string;
  let captainId: string;
  let captainToken: string;
  let opponentCaptainId: string;

  let owner1Pitch1Id: string;
  let owner1Pitch2Id: string;
  let owner2PitchId: string;

  let challengerTeamId: string;
  let opponentTeamId: string;
  let gameOptionId: string;

  // Base timestamps for range tests
  const rangeStart = new Date("2026-09-10T10:00:00.000Z");
  const rangeEnd = new Date("2026-09-10T16:00:00.000Z");

  // Booking IDs for range verification
  let leftEdgeBookingId: string;
  let rightEdgeBookingId: string;
  let insideBookingId: string;
  let beforeRangeBookingId: string;
  let afterRangeBookingId: string;
  let otherOwnerBookingId: string;

  let makeBooking: (
    pitchId: string,
    startAt: Date,
    endAt: Date,
    status?: any,
    deadline?: Date,
  ) => Promise<string>;

  beforeAll(async () => {
    // 1. Create users
    const [uOwner1, uOwner2, uCap, uOppCap] = await Promise.all([
      prisma.user.create({
        data: {
          email: uniqueEmail(`owner1_${runId}`),
          passwordHash: password,
          displayName: "Dashboard Owner 1",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`owner2_${runId}`),
          passwordHash: password,
          displayName: "Dashboard Owner 2",
          roles: ["PITCH_OWNER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`cap_${runId}`),
          passwordHash: password,
          displayName: "Challenger Captain",
          roles: ["PLAYER"],
        },
      }),
      prisma.user.create({
        data: {
          email: uniqueEmail(`oppcap_${runId}`),
          passwordHash: password,
          displayName: "Opponent Captain",
          roles: ["PLAYER"],
        },
      }),
    ]);

    owner1Id = uOwner1.id;
    owner1Token = signAccessToken({ userId: owner1Id, roles: ["PITCH_OWNER"] });
    owner2Id = uOwner2.id;
    owner2Token = signAccessToken({ userId: owner2Id, roles: ["PITCH_OWNER"] });
    captainId = uCap.id;
    captainToken = signAccessToken({ userId: captainId, roles: ["PLAYER"] });
    opponentCaptainId = uOppCap.id;

    // 2. Create pitches
    const [p1, p2, p3] = await Promise.all([
      prisma.pitch.create({
        data: {
          ownerId: owner1Id,
          name: `Algiers Arena Alpha ${runId}`,
          description: "Owner 1 Pitch 1",
          address: "10 Didouche Mourad",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          amenities: ["LIGHTING"],
        },
      }),
      prisma.pitch.create({
        data: {
          ownerId: owner1Id,
          name: `Algiers Arena Beta ${runId}`,
          description: "Owner 1 Pitch 2",
          address: "12 Didouche Mourad",
          city: "Algiers",
          lat: 36.75,
          lng: 3.05,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          amenities: ["LIGHTING"],
        },
      }),
      prisma.pitch.create({
        data: {
          ownerId: owner2Id,
          name: `Oran Complex Gamma ${runId}`,
          description: "Owner 2 Pitch",
          address: "5 Rue Larbi Ben M'hidi",
          city: "Oran",
          lat: 35.69,
          lng: -0.63,
          surface: "ARTIFICIAL_TURF",
          currency: "DZD",
          amenities: ["LIGHTING"],
        },
      }),
    ]);

    owner1Pitch1Id = p1.id;
    owner1Pitch2Id = p2.id;
    owner2PitchId = p3.id;

    // Create game option for pitch 1
    const gOpt = await prisma.gameOption.create({
      data: {
        pitchId: owner1Pitch1Id,
        format: "FIVE_A_SIDE",
        durationMinutes: 60,
        priceAmountMinor: 400000,
        currency: "DZD",
        isActive: true,
      },
    });
    gameOptionId = gOpt.id;

    // 3. Create teams and memberships
    const [t1, t2] = await Promise.all([
      prisma.team.create({
        data: {
          name: `FC Alger Centre ${runId}`,
          lat: 36.75,
          lng: 3.05,
        },
      }),
      prisma.team.create({
        data: {
          name: `USM Hydra ${runId}`,
          lat: 36.75,
          lng: 3.05,
        },
      }),
    ]);

    challengerTeamId = t1.id;
    opponentTeamId = t2.id;

    await Promise.all([
      prisma.teamMembership.create({
        data: {
          teamId: challengerTeamId,
          userId: captainId,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      }),
      prisma.teamMembership.create({
        data: {
          teamId: opponentTeamId,
          userId: opponentCaptainId,
          role: "CAPTAIN",
          status: "ACTIVE",
        },
      }),
    ]);

    // Helper to create test challenge + booking
    makeBooking = async (
      pitchId: string,
      startAt: Date,
      endAt: Date,
      status: any = "CONFIRMED",
      deadline?: Date,
    ) => {
      const [cAvail, oAvail] = await Promise.all([
        prisma.teamAvailability.create({
          data: {
            teamId: challengerTeamId,
            createdById: captainId,
            format: "FIVE_A_SIDE",
            startAt,
            endAt,
            originLat: 36.75,
            originLng: 3.05,
            radiusKm: 10,
            status: "MATCHED",
            expiresAt: endAt,
          },
        }),
        prisma.teamAvailability.create({
          data: {
            teamId: opponentTeamId,
            createdById: opponentCaptainId,
            format: "FIVE_A_SIDE",
            startAt,
            endAt,
            originLat: 36.75,
            originLng: 3.05,
            radiusKm: 10,
            status: "MATCHED",
            expiresAt: endAt,
          },
        }),
      ]);

      const ch = await prisma.matchChallenge.create({
        data: {
          challengerTeamId,
          opponentTeamId,
          organizerUserId: captainId,
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 10,
          format: "FIVE_A_SIDE",
          status: "ACCEPTED",
          startAt,
          endAt,
          challengerAvailabilityId: cAvail.id,
          opponentAvailabilityId: oAvail.id,
          responseDeadline: startAt,
          bookingDeadline: startAt,
        },
      });

      const b = await prisma.booking.create({
        data: {
          pitchId,
          challengeId: ch.id,
          gameOptionId,
          organizerUserId: captainId,
          challengerTeamId,
          opponentTeamId,
          startAt,
          endAt,
          priceAmountMinor: 400000,
          currency: "DZD",
          format: "FIVE_A_SIDE",
          durationMinutes: 60,
          status,
          paymentStatus: "UNPAID",
          ownerResponseDeadline: deadline ?? new Date(startAt.getTime() - 2 * 3600 * 1000),
        },
      });
      return b.id;
    };

    // Range is 10:00 to 16:00
    // 1. Left edge overlap: 09:00 to 11:00 (starts before 10:00, ends after 10:00)
    leftEdgeBookingId = await makeBooking(
      owner1Pitch1Id,
      new Date("2026-09-10T09:00:00.000Z"),
      new Date("2026-09-10T11:00:00.000Z"),
      "CONFIRMED",
    );

    // 2. Right edge overlap: 15:00 to 17:00 (starts before 16:00, ends after 16:00)
    rightEdgeBookingId = await makeBooking(
      owner1Pitch2Id,
      new Date("2026-09-10T15:00:00.000Z"),
      new Date("2026-09-10T17:00:00.000Z"),
      "CONFIRMED",
    );

    // 3. Fully inside: 12:00 to 13:00
    insideBookingId = await makeBooking(
      owner1Pitch1Id,
      new Date("2026-09-10T12:00:00.000Z"),
      new Date("2026-09-10T13:00:00.000Z"),
      "PENDING_OWNER_CONFIRMATION",
    );

    // 4. Before range: 07:00 to 08:30 (ends before 10:00)
    beforeRangeBookingId = await makeBooking(
      owner1Pitch1Id,
      new Date("2026-09-10T07:00:00.000Z"),
      new Date("2026-09-10T08:30:00.000Z"),
      "CONFIRMED",
    );

    // 5. After range: 17:30 to 19:00 (starts after 16:00)
    afterRangeBookingId = await makeBooking(
      owner1Pitch2Id,
      new Date("2026-09-10T17:30:00.000Z"),
      new Date("2026-09-10T19:00:00.000Z"),
      "CONFIRMED",
    );

    // 6. Other owner's pitch overlapping range: 11:00 to 12:00
    otherOwnerBookingId = await makeBooking(
      owner2PitchId,
      new Date("2026-09-10T11:00:00.000Z"),
      new Date("2026-09-10T12:00:00.000Z"),
      "CONFIRMED",
    );
  });

  afterAll(async () => {
    await disconnectTestDependencies();
  });

  // =========================================================================
  // 1. Time-Range List Tests
  // =========================================================================

  describe("Time-range owner booking list", () => {
    it("returns Bookings overlapping either edge and inside range across all owner's pitches", async () => {
      const res = await request(app)
        .get(
          `/api/v1/bookings/owner?from=${rangeStart.toISOString()}&to=${rangeEnd.toISOString()}`,
        )
        .set(authHeader(owner1Token));

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("items");

      const returnedIds = res.body.items.map((b: any) => b.id);

      // Overlaps left edge (09:00 - 11:00) must be included
      expect(returnedIds).toContain(leftEdgeBookingId);

      // Overlaps right edge (15:00 - 17:00) must be included
      expect(returnedIds).toContain(rightEdgeBookingId);

      // Inside range (12:00 - 13:00) must be included
      expect(returnedIds).toContain(insideBookingId);

      // Out-of-range bookings must be excluded
      expect(returnedIds).not.toContain(beforeRangeBookingId);
      expect(returnedIds).not.toContain(afterRangeBookingId);

      // Across all owner's pitches (pitch 1 and pitch 2)
      const pitchIds = new Set(res.body.items.map((b: any) => b.pitchId));
      expect(pitchIds).toContain(owner1Pitch1Id);
      expect(pitchIds).toContain(owner1Pitch2Id);

      // Chronological ordering by startAt
      const startTimes = res.body.items.map((b: any) => new Date(b.startAt).getTime());
      for (let i = 1; i < startTimes.length; i++) {
        expect(startTimes[i]!).toBeGreaterThanOrEqual(startTimes[i - 1]!);
      }
    });

    it("excludes other owners' Bookings even when in range", async () => {
      const res = await request(app)
        .get(
          `/api/v1/bookings/owner?from=${rangeStart.toISOString()}&to=${rangeEnd.toISOString()}`,
        )
        .set(authHeader(owner1Token));

      expect(res.status).toBe(200);
      const returnedIds = res.body.items.map((b: any) => b.id);
      expect(returnedIds).not.toContain(otherOwnerBookingId);
    });

    it("refuses queries exceeding 31 days with 400 VALIDATION_ERROR", async () => {
      const from = "2026-08-01T00:00:00.000Z";
      const to = new Date(new Date(from).getTime() + 32 * 24 * 3600 * 1000).toISOString();

      const res = await request(app)
        .get(`/api/v1/bookings/owner?from=${from}&to=${to}`)
        .set(authHeader(owner1Token));

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("VALIDATION_ERROR");
    });

    it("refuses queries where to is before from with 400 VALIDATION_ERROR", async () => {
      const from = "2026-09-15T00:00:00.000Z";
      const to = "2026-09-10T00:00:00.000Z";

      const res = await request(app)
        .get(`/api/v1/bookings/owner?from=${from}&to=${to}`)
        .set(authHeader(owner1Token));

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("VALIDATION_ERROR");
    });

    it("refuses queries where only from or only to is provided", async () => {
      const fromOnly = await request(app)
        .get(`/api/v1/bookings/owner?from=${rangeStart.toISOString()}`)
        .set(authHeader(owner1Token));
      expect(fromOnly.status).toBe(400);

      const toOnly = await request(app)
        .get(`/api/v1/bookings/owner?to=${rangeEnd.toISOString()}`)
        .set(authHeader(owner1Token));
      expect(toOnly.status).toBe(400);
    });

    it("combines range with pitchId and status filters", async () => {
      // Filter by pitch1 only
      const pitchFiltered = await request(app)
        .get(
          `/api/v1/bookings/owner?from=${rangeStart.toISOString()}&to=${rangeEnd.toISOString()}&pitchId=${owner1Pitch1Id}`,
        )
        .set(authHeader(owner1Token));

      expect(pitchFiltered.status).toBe(200);
      for (const item of pitchFiltered.body.items) {
        expect(item.pitchId).toBe(owner1Pitch1Id);
      }
      expect(pitchFiltered.body.items.some((b: any) => b.id === leftEdgeBookingId)).toBe(true);
      expect(pitchFiltered.body.items.some((b: any) => b.id === rightEdgeBookingId)).toBe(false);

      // Filter by status=CONFIRMED only
      const statusFiltered = await request(app)
        .get(
          `/api/v1/bookings/owner?from=${rangeStart.toISOString()}&to=${rangeEnd.toISOString()}&status=CONFIRMED`,
        )
        .set(authHeader(owner1Token));

      expect(statusFiltered.status).toBe(200);
      for (const item of statusFiltered.body.items) {
        expect(item.status).toBe("CONFIRMED");
      }
      expect(statusFiltered.body.items.some((b: any) => b.id === insideBookingId)).toBe(false);
    });
  });

  // =========================================================================
  // 2. Action Queue Tests
  // =========================================================================

  describe("Action queue (/api/v1/bookings/action-queue)", () => {
    let testPendingBookingId: string;
    const futureBookingStart = new Date(Date.now() + 24 * 3600 * 1000);
    const futureBookingEnd = new Date(Date.now() + 26 * 3600 * 1000);

    it("new pending booking confirmation appears in action queue for Pitch Owner with deadline", async () => {
      // Create pending booking with future deadline
      const deadline = new Date(Date.now() + 12 * 3600 * 1000);
      testPendingBookingId = await makeBooking(
        owner1Pitch1Id,
        futureBookingStart,
        futureBookingEnd,
        "PENDING_OWNER_CONFIRMATION",
        deadline,
      );

      const res = await request(app)
        .get("/api/v1/bookings/action-queue")
        .set(authHeader(owner1Token));

      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty("items");

      const item = res.body.items.find((i: any) => i.bookingId === testPendingBookingId);
      expect(item).toBeDefined();
      expect(item.type).toBe("OWNER_CONFIRMATION");
      expect(item.pitchName).toContain("Algiers Arena Alpha");
      expect(item.deadline).toBe(deadline.toISOString());
      expect(item.canAct).toBe(true);

      // Also appears in ownerConfirmationsPending array
      expect(res.body.ownerConfirmationsPending).toBeDefined();
      const inArray = res.body.ownerConfirmationsPending.find(
        (i: any) => i.bookingId === testPendingBookingId,
      );
      expect(inArray).toBeDefined();
    });

    it("action queue items are sorted by deadline ascending", async () => {
      // Create second pending booking with an earlier deadline
      const earlierDeadline = new Date(Date.now() + 3 * 3600 * 1000);
      const earlierBookingId = await makeBooking(
        owner1Pitch2Id,
        new Date(Date.now() + 18 * 3600 * 1000),
        new Date(Date.now() + 20 * 3600 * 1000),
        "PENDING_OWNER_CONFIRMATION",
        earlierDeadline,
      );

      const res = await request(app)
        .get("/api/v1/bookings/action-queue")
        .set(authHeader(owner1Token));

      expect(res.status).toBe(200);
      const items = res.body.items;

      const idxEarlier = items.findIndex((i: any) => i.bookingId === earlierBookingId);
      const idxLater = items.findIndex((i: any) => i.bookingId === testPendingBookingId);

      expect(idxEarlier).toBeGreaterThanOrEqual(0);
      expect(idxLater).toBeGreaterThanOrEqual(0);
      expect(idxEarlier).toBeLessThan(idxLater);
    });

    it("pending booking disappears from action queue after owner confirms", async () => {
      // Confirm the booking
      const confirmRes = await request(app)
        .post(`/api/v1/bookings/${testPendingBookingId}/confirm`)
        .set(authHeader(owner1Token))
        .set("Idempotency-Key", randomUUID())
        .send({});

      expect(confirmRes.status).toBe(200);

      // Verify it disappeared from action queue
      const queueRes = await request(app)
        .get("/api/v1/bookings/action-queue")
        .set(authHeader(owner1Token));

      expect(queueRes.status).toBe(200);
      const item = queueRes.body.items.find((i: any) => i.bookingId === testPendingBookingId);
      expect(item).toBeUndefined();
    });

    it("pending booking disappears from action queue after owner declines", async () => {
      // Create another pending booking
      const declinedBookingId = await makeBooking(
        owner1Pitch1Id,
        new Date(Date.now() + 30 * 3600 * 1000),
        new Date(Date.now() + 32 * 3600 * 1000),
        "PENDING_OWNER_CONFIRMATION",
        new Date(Date.now() + 10 * 3600 * 1000),
      );

      // Decline it
      const declineRes = await request(app)
        .post(`/api/v1/bookings/${declinedBookingId}/decline`)
        .set(authHeader(owner1Token))
        .set("Idempotency-Key", randomUUID())
        .send({ reason: "Pitch maintenance" });

      expect(declineRes.status).toBe(200);

      // Verify it disappeared
      const queueRes = await request(app)
        .get("/api/v1/bookings/action-queue")
        .set(authHeader(owner1Token));

      expect(queueRes.status).toBe(200);
      const item = queueRes.body.items.find((i: any) => i.bookingId === declinedBookingId);
      expect(item).toBeUndefined();
    });

    it("expired pending booking does not appear in action queue", async () => {
      // Create booking whose deadline is in the past
      const expiredBookingId = await makeBooking(
        owner1Pitch1Id,
        new Date(Date.now() + 30 * 3600 * 1000),
        new Date(Date.now() + 32 * 3600 * 1000),
        "PENDING_OWNER_CONFIRMATION",
        new Date(Date.now() - 3600 * 1000), // 1 hour ago
      );

      const queueRes = await request(app)
        .get("/api/v1/bookings/action-queue")
        .set(authHeader(owner1Token));

      expect(queueRes.status).toBe(200);
      const item = queueRes.body.items.find((i: any) => i.bookingId === expiredBookingId);
      expect(item).toBeUndefined();

      const detail = await request(app)
        .get(`/api/v1/bookings/${expiredBookingId}`)
        .set(authHeader(owner1Token));
      expect(detail.body.viewerPermissions).toMatchObject({ canConfirm: false, canDecline: false });
    });

    it("pending outcome reports and owner score submissions still appear for the owner", async () => {
      // Ended one hour ago: inside both the outcome reporting and score submission windows
      const endAt = new Date(Date.now() - 3600 * 1000);
      const startAt = new Date(endAt.getTime() - 3600 * 1000);
      const playedBookingId = await makeBooking(owner1Pitch2Id, startAt, endAt, "CONFIRMED");
      const match = await prisma.match.create({
        data: {
          bookingId: playedBookingId,
          homeTeamId: challengerTeamId,
          awayTeamId: opponentTeamId,
          homeCaptainId: captainId,
          awayCaptainId: opponentCaptainId,
          pitchOwnerId: owner1Id,
          startAt,
          endAt,
          format: "FIVE_A_SIDE",
          status: "AWAITING_RESULTS",
        },
      });

      const res = await request(app)
        .get("/api/v1/bookings/action-queue")
        .set(authHeader(owner1Token));

      expect(res.status).toBe(200);
      const report = res.body.ownerReportsPending.find(
        (i: any) => i.bookingId === playedBookingId,
      );
      expect(report).toMatchObject({ type: "OWNER_REPORT", canAct: true });
      expect(report.deadline).toBe(new Date(endAt.getTime() + 24 * 3600 * 1000).toISOString());

      const score = res.body.ownerScoresPending.find((i: any) => i.matchId === match.id);
      expect(score).toMatchObject({ type: "OWNER_SCORE", bookingId: playedBookingId });
      expect(score.deadline).toBe(new Date(endAt.getTime() + 48 * 3600 * 1000).toISOString());

      // The detail view's flags agree: the game ended, so score yes, cancel no
      const detail = await request(app)
        .get(`/api/v1/bookings/${playedBookingId}`)
        .set(authHeader(owner1Token));
      expect(detail.body.viewerPermissions).toMatchObject({
        canCancel: false,
        canSubmitScore: true,
        canMarkPayment: true,
      });

      // Another owner sees neither
      const otherRes = await request(app)
        .get("/api/v1/bookings/action-queue")
        .set(authHeader(owner2Token));
      expect(otherRes.body.items.some((i: any) => i.bookingId === playedBookingId)).toBe(false);
    });

    it("Captains calling action-queue do NOT see owner confirmation items", async () => {
      // Call action-queue with captain's token
      const res = await request(app)
        .get("/api/v1/bookings/action-queue")
        .set(authHeader(captainToken));

      expect(res.status).toBe(200);
      const ownerConfirmationItems = res.body.items.filter(
        (i: any) => i.type === "OWNER_CONFIRMATION" || i.type === "OWNER_SCORE",
      );
      expect(ownerConfirmationItems).toHaveLength(0);
      if (res.body.ownerConfirmationsPending) {
        expect(res.body.ownerConfirmationsPending).toHaveLength(0);
      }
    });
  });
});
