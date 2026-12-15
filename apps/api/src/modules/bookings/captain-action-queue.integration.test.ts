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

describe("Captain items in the viewer action queue (integration, 15.3)", { timeout: 60000 }, () => {
  let app: Express;
  let ownerId: string;
  const hour = 3600 * 1000;

  type Item = {
    type: string;
    challengeId?: string;
    bookingId?: string;
    matchId?: string;
    teamId?: string;
    teamName?: string;
    opponentTeamId?: string;
    opponentTeamName?: string;
    deadline?: string;
    canAct: boolean;
    title: string;
    description?: string;
    challengerTeamId?: string;
    challengerTeamName?: string;
  };

  beforeAll(async () => {
    app = createApp();
    ownerId = (await createTestUserWithRoles(app, ["PITCH_OWNER"])).user.id;
  });

  afterAll(async () => {
    await disconnectTestDependencies();
  });

  async function captain() {
    const u = await registerTestUser(app);
    return { id: u.user.id as string, token: u.accessToken as string };
  }

  async function captainsTeam(userId: string, label: string) {
    const team = await prisma.team.create({
      data: { name: `${label} ${randomUUID().slice(0, 6)}`, lat: 36.75, lng: 3.05 },
    });
    await prisma.teamMembership.create({
      data: { teamId: team.id, userId, role: "CAPTAIN", status: "ACTIVE" },
    });
    return team;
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

  /** Two Captains, a Team each, and a challenge from the first Team to the second. */
  async function world(opts: {
    status: "PENDING" | "ACCEPTED";
    responseDeadline?: Date;
    bookingDeadline?: Date;
  }) {
    const [a, b] = [await captain(), await captain()];
    const [chal, opp] = [await captainsTeam(a.id, "Chal"), await captainsTeam(b.id, "Opp")];
    const at = new Date(Date.now() + 72 * hour);
    const [ca, oa] = [await availability(chal.id, a.id, at), await availability(opp.id, b.id, at)];
    const challenge = await prisma.matchChallenge.create({
      data: {
        challengerTeamId: chal.id,
        opponentTeamId: opp.id,
        challengerAvailabilityId: ca.id,
        opponentAvailabilityId: oa.id,
        organizerUserId: a.id,
        format: "FIVE_A_SIDE",
        originLat: 36.75,
        originLng: 3.05,
        radiusKm: 15,
        status: opts.status,
        startAt: at,
        endAt: new Date(at.getTime() + hour),
        responseDeadline: opts.responseDeadline ?? new Date(Date.now() + 24 * hour),
        bookingDeadline: opts.bookingDeadline ?? null,
        respondedAt: opts.status === "ACCEPTED" ? new Date() : null,
      },
    });
    return { a, b, chal, opp, challenge, at };
  }

  async function pitch() {
    return prisma.pitch.create({
      data: {
        name: `Pitch ${randomUUID().slice(0, 6)}`,
        ownerId,
        address: "Queue Road",
        city: "Algiers",
        surface: "ARTIFICIAL_TURF",
        lat: 36.75,
        lng: 3.05,
        currency: "DZD",
        isActive: true,
      },
    });
  }

  async function booking(
    w: Awaited<ReturnType<typeof world>>,
    status: "PENDING_OWNER_CONFIRMATION" | "CONFIRMED" | "DECLINED",
    at: Date = w.at,
  ) {
    const p = await pitch();
    return prisma.booking.create({
      data: {
        pitchId: p.id,
        challengeId: w.challenge.id,
        organizerUserId: w.a.id,
        challengerTeamId: w.chal.id,
        opponentTeamId: w.opp.id,
        startAt: at,
        endAt: new Date(at.getTime() + hour),
        priceAmountMinor: 6000,
        status,
        ownerResponseDeadline: new Date(Date.now() + 12 * hour),
        declinedAt: status === "DECLINED" ? new Date() : null,
      },
    });
  }

  async function itemsFor(token: string): Promise<Item[]> {
    const res = await request(app).get("/api/v1/bookings/action-queue").set(authHeader(token));
    expect(res.status).toBe(200);
    return res.body.items as Item[];
  }

  const ofType = (items: Item[], type: string) => items.filter((i) => i.type === type);

  it("asks the challenged Captain to answer, by the response deadline", async () => {
    const w = await world({ status: "PENDING" });
    const answers = ofType(await itemsFor(w.b.token), "CAPTAIN_ANSWER");
    expect(answers).toEqual([
      expect.objectContaining({
        challengeId: w.challenge.id,
        teamId: w.opp.id,
        teamName: w.opp.name,
        opponentTeamId: w.chal.id,
        opponentTeamName: w.chal.name,
        deadline: w.challenge.responseDeadline.toISOString(),
        canAct: true,
      }),
    ]);
    expect(answers[0]?.bookingId).toBeUndefined();
    expect(ofType(await itemsFor(w.a.token), "CAPTAIN_ANSWER")).toEqual([]);
  });

  it("asks the Organizer to book a Pitch for an accepted challenge", async () => {
    const bookingDeadline = new Date(Date.now() + 48 * hour);
    const w = await world({ status: "ACCEPTED", bookingDeadline });
    expect(ofType(await itemsFor(w.a.token), "CAPTAIN_BOOK")).toEqual([
      expect.objectContaining({
        challengeId: w.challenge.id,
        teamName: w.chal.name,
        opponentTeamName: w.opp.name,
        deadline: bookingDeadline.toISOString(),
      }),
    ]);
    const forB = await itemsFor(w.b.token);
    expect([...ofType(forB, "CAPTAIN_BOOK"), ...ofType(forB, "CAPTAIN_BOOK_AGAIN")]).toEqual([]);
  });

  it("offers no Book a Pitch while a request is waiting", async () => {
    const w = await world({ status: "ACCEPTED", bookingDeadline: new Date(Date.now() + 48 * hour) });
    await booking(w, "PENDING_OWNER_CONFIRMATION");
    const items = await itemsFor(w.a.token);
    expect(
      items.filter(
        (i) => i.challengeId === w.challenge.id && (i.type === "CAPTAIN_BOOK" || i.type === "CAPTAIN_BOOK_AGAIN"),
      ),
    ).toEqual([]);
  });

  it("offers Book again after the Pitch Owner declines", async () => {
    const w = await world({ status: "ACCEPTED", bookingDeadline: new Date(Date.now() + 48 * hour) });
    const declined = await booking(w, "DECLINED");
    const items = await itemsFor(w.a.token);
    expect(ofType(items, "CAPTAIN_BOOK")).toEqual([]);
    expect(ofType(items, "CAPTAIN_BOOK_AGAIN")).toEqual([
      expect.objectContaining({ challengeId: w.challenge.id, bookingId: declined.id }),
    ]);
  });

  /** A confirmed Booking and its SCHEDULED match, with the home side on the challenger's Team. */
  async function playedMatch(start: Date) {
    const w = await world({ status: "ACCEPTED", bookingDeadline: new Date(start.getTime() - hour) });
    const b = await booking(w, "CONFIRMED", start);
    const match = await prisma.match.create({
      data: {
        bookingId: b.id,
        homeTeamId: w.chal.id,
        awayTeamId: w.opp.id,
        homeCaptainId: w.a.id,
        awayCaptainId: w.b.id,
        pitchOwnerId: ownerId,
        startAt: start,
        endAt: new Date(start.getTime() + hour),
        format: "FIVE_A_SIDE",
      },
    });
    return { ...w, booking: b, match };
  }

  it("asks each Captain for the score after the scheduled end, until their side submits", async () => {
    const m = await playedMatch(new Date(Date.now() - 2 * hour));
    const deadline = new Date(m.match.endAt.getTime() + 48 * hour).toISOString();
    expect(ofType(await itemsFor(m.a.token), "CAPTAIN_SCORE")).toEqual([
      expect.objectContaining({
        matchId: m.match.id,
        bookingId: m.booking.id,
        teamName: m.chal.name,
        opponentTeamName: m.opp.name,
        deadline,
      }),
    ]);
    expect(ofType(await itemsFor(m.b.token), "CAPTAIN_SCORE")).toHaveLength(1);

    await prisma.matchResultSubmission.create({
      data: { matchId: m.match.id, submitterUserId: m.a.id, role: "HOME_CAPTAIN", homeScore: 2, awayScore: 1 },
    });
    expect(ofType(await itemsFor(m.a.token), "CAPTAIN_SCORE")).toEqual([]);
    expect(ofType(await itemsFor(m.b.token), "CAPTAIN_SCORE")).toEqual([
      expect.objectContaining({ matchId: m.match.id, teamName: m.opp.name, opponentTeamName: m.chal.name }),
    ]);
  });

  it("asks for no score before the scheduled end", async () => {
    const m = await playedMatch(new Date(Date.now() - hour / 2));
    expect(ofType(await itemsFor(m.a.token), "CAPTAIN_SCORE")).toEqual([]);
    expect(ofType(await itemsFor(m.b.token), "CAPTAIN_SCORE")).toEqual([]);
  });

  it("offers the dissenting Captain the agreed score until the window closes", async () => {
    const m = await playedMatch(new Date(Date.now() - 3 * hour));
    await prisma.match.update({ where: { id: m.match.id }, data: { status: "CONSENSUS_PENDING" } });
    await prisma.matchResultSubmission.createMany({
      data: [
        { matchId: m.match.id, submitterUserId: m.a.id, role: "HOME_CAPTAIN", homeScore: 2, awayScore: 1 },
        { matchId: m.match.id, submitterUserId: m.b.id, role: "AWAY_CAPTAIN", homeScore: 1, awayScore: 1 },
        { matchId: m.match.id, submitterUserId: ownerId, role: "PITCH_OWNER", homeScore: 2, awayScore: 1 },
      ],
    });
    const closesAt = new Date(Date.now() + 20 * hour);
    await prisma.matchConsensusWindow.create({
      data: {
        matchId: m.match.id,
        proposedHomeScore: 2,
        proposedAwayScore: 1,
        dissentingRole: "AWAY_CAPTAIN",
        opensAt: new Date(),
        closesAt,
        status: "OPEN",
      },
    });
    expect(ofType(await itemsFor(m.b.token), "CAPTAIN_MAJORITY")).toEqual([
      expect.objectContaining({ matchId: m.match.id, bookingId: m.booking.id, deadline: closesAt.toISOString() }),
    ]);
    const forA = await itemsFor(m.a.token);
    expect([...ofType(forA, "CAPTAIN_MAJORITY"), ...ofType(forA, "CAPTAIN_SCORE")]).toEqual([]);
  });

  it("lists both Teams' items for a Captain of two Teams", async () => {
    const [two, x, y] = [await captain(), await captain(), await captain()];
    const [t1, t2] = [await captainsTeam(two.id, "First"), await captainsTeam(two.id, "Second")];
    const [tx, ty] = [await captainsTeam(x.id, "X"), await captainsTeam(y.id, "Y")];
    const at = new Date(Date.now() + 72 * hour);
    for (const [from, fromCaptain, to] of [
      [tx, x, t1],
      [ty, y, t2],
    ] as const) {
      const [fa, ta] = [await availability(from.id, fromCaptain.id, at), await availability(to.id, two.id, at)];
      await prisma.matchChallenge.create({
        data: {
          challengerTeamId: from.id,
          opponentTeamId: to.id,
          challengerAvailabilityId: fa.id,
          opponentAvailabilityId: ta.id,
          organizerUserId: fromCaptain.id,
          format: "FIVE_A_SIDE",
          originLat: 36.75,
          originLng: 3.05,
          radiusKm: 15,
          status: "PENDING",
          startAt: at,
          endAt: new Date(at.getTime() + hour),
          responseDeadline: new Date(Date.now() + 24 * hour),
        },
      });
    }
    const answers = ofType(await itemsFor(two.token), "CAPTAIN_ANSWER");
    expect(answers.map((i) => i.teamName).sort()).toEqual([t1.name, t2.name].sort());
  });

  it("drops an item once its deadline has passed", async () => {
    const w = await world({ status: "PENDING", responseDeadline: new Date(Date.now() - 60 * 1000) });
    expect(ofType(await itemsFor(w.b.token), "CAPTAIN_ANSWER")).toEqual([]);
  });

  it("names both Teams on a Booking outcome to review", async () => {
    const w = await world({ status: "ACCEPTED", bookingDeadline: new Date(Date.now() - 4 * hour) });
    const b = await booking(w, "CONFIRMED", new Date(Date.now() - 3 * hour));
    const report = await prisma.bookingOutcomeReport.create({ data: { bookingId: b.id, ownerId } });
    await prisma.bookingTeamOutcome.create({
      data: {
        reportId: report.id,
        bookingId: b.id,
        teamId: w.chal.id,
        type: "COMPLETED",
        state: "PENDING_RESPONSE",
        responseDeadline: new Date(Date.now() + 24 * hour),
      },
    });
    expect(ofType(await itemsFor(w.a.token), "CAPTAIN_REVIEW")).toEqual([
      expect.objectContaining({
        bookingId: b.id,
        challengerTeamId: w.chal.id,
        challengerTeamName: w.chal.name,
        opponentTeamId: w.opp.id,
        opponentTeamName: w.opp.name,
      }),
    ]);
  });
});
