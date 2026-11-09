import { randomUUID } from "node:crypto";
import type { Express } from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../app";
import { prisma } from "../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  registerTestUser,
} from "../../test/integration-helpers";

describe("Captain action queue (integration, #54)", { timeout: 60000 }, () => {
  let app: Express;
  let captainA: { id: string };
  let tokenA: string;
  let captainB: { id: string };
  let tokenB: string;
  // outcome ids
  const ids: Record<string, string> = {};

  const hour = 3600 * 1000;

  async function team(label: string) {
    return prisma.team.create({
      data: {
        name: `${label} ${randomUUID().slice(0, 6)}`,
        lat: 36.75,
        lng: 3.05,
      },
    });
  }

  async function availability(teamId: string, createdById: string, at: Date) {
    return prisma.teamAvailability.create({
      data: {
        teamId,
        createdById,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        startAt: at,
        endAt: new Date(at.getTime() + hour),
        expiresAt: at,
        status: "MATCHED",
      },
    });
  }

  /** A Booking between `chal` (organized by captainA) and `opp` (availability by `oppCaptainId`), one PENDING outcome for `outcomeTeam`. */
  async function seed(
    key: string,
    opts: {
      ownerId: string;
      oppCaptainId: string;
      outcomeSide: "challenger" | "opponent";
      deadline: Date;
      withMatch?: { homeCaptainId: string; awayCaptainId: string };
    },
  ) {
    const at = new Date(Date.now() - 3 * hour);
    const [chal, opp] = [await team("Chal"), await team("Opp")];
    const [ca, oa] = [
      await availability(chal.id, captainA.id, at),
      await availability(opp.id, opts.oppCaptainId, at),
    ];
    const pitch = await prisma.pitch.create({
      data: {
        name: `Arena ${randomUUID().slice(0, 6)}`,
        ownerId: opts.ownerId,
        address: "Queue Road",
        city: "Algiers",
        surface: "ARTIFICIAL_TURF",
        lat: 36.75,
        lng: 3.05,
        currency: "DZD",
        isActive: true,
      },
    });
    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: chal.id,
        opponentTeamId: opp.id,
        challengerAvailabilityId: ca.id,
        opponentAvailabilityId: oa.id,
        organizerUserId: captainA.id,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 10,
        status: "ACCEPTED",
        startAt: at,
        endAt: new Date(at.getTime() + hour),
        responseDeadline: at,
      },
    });
    const booking = await prisma.booking.create({
      data: {
        pitchId: pitch.id,
        challengeId: challenge.id,
        organizerUserId: captainA.id,
        challengerTeamId: chal.id,
        opponentTeamId: opp.id,
        startAt: at,
        endAt: new Date(at.getTime() + hour),
        priceAmountMinor: 6000,
        status: "CONFIRMED",
        ownerResponseDeadline: at,
        confirmedAt: at,
      },
    });
    if (opts.withMatch) {
      await prisma.match.create({
        data: {
          bookingId: booking.id,
          homeTeamId: chal.id,
          awayTeamId: opp.id,
          homeCaptainId: opts.withMatch.homeCaptainId,
          awayCaptainId: opts.withMatch.awayCaptainId,
          pitchOwnerId: opts.ownerId,
          startAt: at,
          endAt: new Date(at.getTime() + hour),
          format: "FIVE_A_SIDE",
        },
      });
    }
    const report = await prisma.bookingOutcomeReport.create({
      data: { bookingId: booking.id, ownerId: opts.ownerId },
    });
    const outcome = await prisma.bookingTeamOutcome.create({
      data: {
        reportId: report.id,
        bookingId: booking.id,
        teamId: opts.outcomeSide === "challenger" ? chal.id : opp.id,
        type: "COMPLETED",
        state: "PENDING_RESPONSE",
        responseDeadline: opts.deadline,
      },
    });
    ids[key] = outcome.id;
  }

  beforeAll(async () => {
    app = createApp();
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    const a = await registerTestUser(app);
    const b = await registerTestUser(app);
    captainA = a.user;
    tokenA = a.accessToken;
    captainB = b.user;
    tokenB = b.accessToken;

    const open = new Date(Date.now() + 24 * hour);
    const past = new Date(Date.now() - hour);
    const base = {
      ownerId: owner.user.id,
      oppCaptainId: captainB.id,
      deadline: open,
    };

    // No Match: A organizes the challenger side, B created the opponent availability.
    await seed("aOpen", { ...base, outcomeSide: "challenger" });
    await seed("aPast", { ...base, outcomeSide: "challenger", deadline: past });
    await seed("bOpen", { ...base, outcomeSide: "opponent" });
    // Match snapshot wins over the Booking: B is the home Captain, A the away Captain.
    await seed("bViaMatch", {
      ...base,
      outcomeSide: "challenger",
      withMatch: { homeCaptainId: captainB.id, awayCaptainId: captainA.id },
    });
  });

  afterAll(async () => {
    await disconnectTestDependencies();
  });

  async function queueFor(token: string) {
    const res = await request(app)
      .get("/api/v1/bookings/action-queue")
      .set(authHeader(token));
    expect(res.status).toBe(200);
    return (res.body.captainReviewsPending as { outcomeId: string }[]).map(
      (r) => r.outcomeId,
    );
  }

  it("shows a Captain only their own outcomes that are still open", async () => {
    expect(await queueFor(tokenA)).toEqual([ids.aOpen]);
  });

  it("follows the Match snapshot and hides outcomes past their deadline", async () => {
    expect((await queueFor(tokenB)).sort()).toEqual(
      [ids.bOpen, ids.bViaMatch].sort(),
    );
  });
});
