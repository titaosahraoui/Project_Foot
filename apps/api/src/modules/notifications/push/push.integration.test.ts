import { randomUUID } from "node:crypto";
import type { Job } from "bullmq";
import jwt from "jsonwebtoken";
import request from "supertest";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../../../app";
import { env } from "../../../config/env";
import { logger } from "../../../lib/logger";
import { prisma } from "../../../lib/prisma";
import type { LifecycleJobData } from "../../../lib/queue";
import { withTransaction } from "../../../lib/transaction";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
  drainOutbox,
  registerTestUser,
  uniqueEmail,
} from "../../../test/integration-helpers";
import { createTestMatch, createTestPlayers, createTestTeam } from "../../../test/match-world";
import { handleLifecycleJob } from "../../../workers/lifecycle.worker";
import { expireDueBookings } from "../../bookings/bookings.service";
import * as matchesService from "../../matches/matches.service";
import { expireDueChallenges } from "../../matchmaking/matchmaking.service";
import * as notificationsService from "../notifications.service";
import { deliverPushes } from "./push.service";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const EXPO = "https://exp.host/--/api/v2/push";

type Account = Awaited<ReturnType<typeof registerTestUser>>;
type Message = { to: string; title: string; body: string; data: Record<string, unknown> } & Record<string, unknown>;
type Answer = { status: "ok"; id?: string } | { status: "error"; message: string; details?: { error: string } };

/** Expo's push service, as documented: it answers each message with a ticket, and each ticket with a receipt. */
class ExpoStandIn {
  readonly messages: Message[] = [];
  readonly authorizations: (string | null)[] = [];
  readonly receiptRequests: string[][] = [];
  ticketFor: (message: Message) => Answer = () => ({ status: "ok", id: randomUUID() });
  receiptFor: (ticketId: string) => Answer | undefined = () => ({ status: "ok" });
  /** Answers a whole request instead, such as while Expo is down. */
  refusal: (messages: Message[]) => Response | undefined | Promise<Response | undefined> = () => undefined;

  readonly fetch = async (input: unknown, init?: RequestInit): Promise<Response> => {
    const body = JSON.parse(String(init?.body));
    this.authorizations.push(new Headers(init?.headers).get("authorization"));
    if (String(input) === `${EXPO}/getReceipts`) {
      this.receiptRequests.push(body.ids);
      const receipts = body.ids.flatMap((id: string) => {
        const receipt = this.receiptFor(id);
        return receipt ? [[id, receipt]] : [];
      });
      return Response.json({ data: Object.fromEntries(receipts) });
    }
    expect(String(input)).toBe(`${EXPO}/send`);
    expect(body.length).toBeLessThanOrEqual(100);
    const refusal = await this.refusal(body);
    if (refusal) return refusal;
    this.messages.push(...body);
    return Response.json({ data: body.map(this.ticketFor) });
  };

  to(token: string): Message[] {
    return this.messages.filter((message) => message.to === token);
  }
}

const notRegistered: Answer = {
  status: "error",
  message: "not a registered push notification recipient",
  details: { error: "DeviceNotRegistered" },
};

describe("push (integration, #319)", { timeout: 60_000 }, () => {
  const app = createApp();
  let expo: ExpoStandIn;

  beforeEach(async () => {
    // Other files, and earlier tests, leave deliveries behind in this worker's database.
    await prisma.pushDevice.deleteMany();
    env.PUSH_PLATFORMS = ["ios", "android"];
    env.EXPO_ACCESS_TOKEN = "expo-access-token";
    env.PUSH_LOG_ONLY = false;
    expo = new ExpoStandIn();
    vi.spyOn(globalThis, "fetch").mockImplementation(expo.fetch as typeof fetch);
  });
  afterEach(() => {
    env.PUSH_PLATFORMS = [];
    env.EXPO_ACCESS_TOKEN = "";
    env.PUSH_LOG_ONLY = false;
  });
  afterAll(async () => {
    await disconnectTestDependencies();
  });

  // ---- the world ----

  const newToken = () => `ExponentPushToken[${randomUUID()}]`;
  const post = (account: Account, path: string, body: object = {}) =>
    request(app).post(`/api/v1${path}`).set(authHeader(account.accessToken)).send(body);

  async function register(account: Account, platform: "ios" | "android" = "ios", token = newToken()) {
    await post(account, "/notifications/push/devices", { token, platform }).expect(204);
    return token;
  }

  /** Records that this account's challenge was accepted, as the matchmaking module does. */
  async function challengeAccepted(account: Account, occurredAt = new Date()): Promise<string> {
    const eventKey = `test:${randomUUID()}`;
    await notificationsService.recordOutboxEvent({
      eventKey,
      eventType: "challenge.accepted",
      payload: { challengeId: randomUUID(), organizerUserId: account.user.id, opponentTeamName: "Casbah United" },
      occurredAt,
    });
    return eventKey;
  }

  async function notify(account: Account): Promise<void> {
    await challengeAccepted(account);
    await drainOutbox();
  }

  const at = (time: Date) => () => time;
  const fromNow = (ms: number) => new Date(Date.now() + ms);

  // ---- sending ----

  it("sends a notification to each of the Player's phones, with what the app needs to open it", async () => {
    const player = await registerTestUser(app);
    const iphone = await register(player);
    const android = await register(player, "android");
    await notify(player);
    await deliverPushes();

    const { body: inbox } = await request(app)
      .get("/api/v1/notifications")
      .set(authHeader(player.accessToken));
    const [notification] = inbox.items;
    expect(expo.to(iphone)).toHaveLength(1);
    expect(expo.to(android)).toHaveLength(1);
    expect(expo.to(iphone)[0]).toMatchObject({
      title: "Challenge Accepted",
      body: "Your match challenge against Casbah United was accepted!",
      badge: 1,
      collapseId: notification.id,
      data: {
        notificationId: notification.id,
        recipientUserId: player.user.id,
        type: "CHALLENGE_ACCEPTED",
        resourceType: "challenge",
        resourceId: notification.resourceId,
      },
    });
    expect(new Set(expo.authorizations)).toEqual(new Set(["Bearer expo-access-token"]));
  });

  it("sends one push per phone for a retried event, with two workers at once", async () => {
    const player = await registerTestUser(app);
    const phones = [await register(player), await register(player, "android")];
    const eventKey = await challengeAccepted(player);

    await Promise.all([drainOutbox(), drainOutbox()]);
    await Promise.all([deliverPushes(), deliverPushes(), deliverPushes()]);
    await prisma.notificationOutbox.update({ where: { eventKey }, data: { processedAt: null } });
    await drainOutbox();
    await deliverPushes();

    expect(phones.map((token) => expo.to(token).length)).toEqual([1, 1]);
  });

  it("writes an event's notifications and pushes together, or none of them", async () => {
    const player = await registerTestUser(app);
    const token = await register(player);
    const eventKey = `test:${randomUUID()}`;
    await notificationsService.recordOutboxEvent(eventKey, "challenge.expired", {
      challengeId: randomUUID(),
      challengerCaptainId: player.user.id,
      opponentCaptainId: randomUUID(), // nobody
    });
    await drainOutbox();
    await deliverPushes();

    expect(expo.to(token)).toEqual([]);
    expect(await prisma.notification.count({ where: { recipientUserId: player.user.id } })).toBe(0);
    await prisma.notificationOutbox.delete({ where: { eventKey } });
  });

  it("gives up a push a worker took and never sent, to the next one", async () => {
    const player = await registerTestUser(app);
    const token = await register(player);
    await notify(player);
    let giveUp = (_: Error) => {};
    vi.mocked(fetch).mockImplementationOnce(() => new Promise((_, reject) => (giveUp = reject)));
    const stalled = deliverPushes();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());

    await deliverPushes();
    expect(expo.to(token)).toEqual([]);
    await deliverPushes(at(fromNow(3 * MINUTE)));
    expect(expo.to(token)).toHaveLength(1);

    // The first worker wakes up after all. It must not touch what the next one saved.
    giveUp(new Error("timeout"));
    await stalled;
    await deliverPushes(at(fromNow(4 * MINUTE)));
    expect(expo.receiptRequests).toEqual([]);
    expect(expo.to(token)).toHaveLength(1);
  });

  // ---- old news ----

  it("sends nothing old after three hours down, but still writes it in the Inbox", async () => {
    const player = await registerTestUser(app);
    const token = await register(player);
    // Recorded before the worker went down, and written now.
    await challengeAccepted(player, fromNow(-3 * HOUR));
    await drainOutbox();
    await deliverPushes();
    // Written before it went down, and due now.
    await notify(player);
    await deliverPushes(at(fromNow(3 * HOUR)));

    expect(expo.to(token)).toEqual([]);
    expect(await prisma.notification.count({ where: { recipientUserId: player.user.id } })).toBe(2);
  });

  it("tells Expo to give up at the same time", async () => {
    const player = await registerTestUser(app);
    const token = await register(player);
    const occurredAt = fromNow(-HOUR);
    await challengeAccepted(player, occurredAt);
    await drainOutbox();
    await deliverPushes();
    expect(expo.to(token)[0]!.expiration).toBe(Math.floor((occurredAt.getTime() + 2 * HOUR) / 1000));
  });

  it("never sends a reminder after its deadline", async () => {
    const player = await registerTestUser(app);
    const token = await register(player);
    const remind = (deadline: Date) =>
      withTransaction((tx) =>
        notificationsService.sendReminder(
          `test:${randomUUID()}`,
          {
            eventType: "challenge.reminder",
            recipientUserId: player.user.id,
            challengeId: randomUUID(),
            challengerTeamName: "Atlas Hydra FC",
            deadline: deadline.toISOString(),
          },
          new Date(),
          tx,
        ),
      );
    await remind(fromNow(20 * MINUTE));
    await deliverPushes(at(fromNow(30 * MINUTE)));
    expect(expo.to(token)).toEqual([]);
    await remind(fromNow(20 * MINUTE));
    await deliverPushes();
    expect(expo.to(token)).toHaveLength(1);
  });

  it("doesn't announce a match that has kicked off when its reminder runs late", async () => {
    const captain = await registerTestUser(app);
    const token = await register(captain);
    const opponent = await registerTestUser(app);
    const remindLate = async (lateBy: number) => {
      const startAt = fromNow(2 * HOUR - lateBy);
      const teams = [await createTestTeam([captain.user.id]), await createTestTeam([opponent.user.id])];
      const id = await createTestMatch(teams[0]!, teams[1]!, { startAt, status: "SCHEDULED" });
      await handleLifecycleJob({
        data: { jobName: "match-reminder", resourceId: id, deadlineIso: fromNow(-lateBy).toISOString() },
      } as Job<LifecycleJobData>);
      await drainOutbox();
      await deliverPushes();
    };
    await remindLate(3 * HOUR);
    expect(expo.to(token)).toEqual([]);
    await remindLate(HOUR);
    expect(expo.to(token).map(({ data }) => data.type)).toEqual(["MATCH_REMINDER"]);
  });

  it("doesn't push a reminder that waited for Expo while its match was cancelled", async () => {
    const captain = await registerTestUser(app);
    const token = await register(captain);
    const teams = [await createTestTeam([captain.user.id]), await createTestTeam(await createTestPlayers(1))];
    const id = await createTestMatch(teams[0]!, teams[1]!, { startAt: fromNow(HOUR), status: "SCHEDULED" });
    await matchesService.sendMatchReminder(id);
    const { bookingId, pitchOwnerId: cancelledByUserId } = await prisma.match.findUniqueOrThrow({ where: { id } });
    await withTransaction((tx) =>
      matchesService.cancelMatchByBookingId(bookingId, { cancelledByUserId, responsibleTeamId: null }, tx),
    );
    await deliverPushes();
    expect(expo.to(token)).toEqual([]);
    expect(await prisma.notification.count({ where: { recipientUserId: captain.user.id } })).toBe(1);
  });

  it("doesn't push that a challenge or a Booking request expired hours ago", async () => {
    const captain = await registerTestUser(app);
    const token = await register(captain);
    const opponent = await registerTestUser(app);
    const expireLate = async (lateBy: number) => {
      const teams = [await createTestTeam([captain.user.id]), await createTestTeam([opponent.user.id])];
      const startAt = fromNow(24 * HOUR);
      const id = await createTestMatch(teams[0]!, teams[1]!, { startAt, status: "SCHEDULED" });
      const { booking } = await prisma.match.findUniqueOrThrow({ where: { id }, include: { booking: true } });
      const deadline = fromNow(-lateBy);
      await prisma.matchChallenge.update({
        where: { id: booking.challengeId! },
        data: { status: "PENDING", responseDeadline: deadline },
      });
      await prisma.booking.update({
        where: { id: booking.id },
        data: { status: "PENDING_OWNER_CONFIRMATION", ownerResponseDeadline: deadline },
      });
      // Not at the deadline: another job, or someone opening the app, can be the one to expire it.
      await expireDueChallenges();
      await expireDueBookings();
      await drainOutbox();
      await deliverPushes();
    };
    await expireLate(3 * HOUR);
    expect(expo.to(token)).toEqual([]);
    expect(await prisma.notification.count({ where: { recipientUserId: captain.user.id } })).toBe(2);
    await expireLate(HOUR);
    expect(new Set(expo.to(token).map(({ data }) => data.type))).toEqual(
      new Set(["CHALLENGE_EXPIRED", "BOOKING_EXPIRED"]),
    );
  });

  it("drops a push the Player has already read in the Inbox", async () => {
    const player = await registerTestUser(app);
    const token = await register(player);
    await notify(player);
    await post(player, "/notifications/read-all").expect(200);
    await deliverPushes();
    expect(expo.to(token)).toEqual([]);
  });

  // ---- the switches ----

  it("stops the pushes of a group that is switched off, never the Inbox", async () => {
    const player = await registerTestUser(app);
    const token = await register(player);
    const settings = () => request(app).get("/api/v1/notifications/push/settings").set(authHeader(player.accessToken));
    const change = (body: object) =>
      request(app).patch("/api/v1/notifications/push/settings").set(authHeader(player.accessToken)).send(body);

    const allOn = { challengesAndBookings: true, matchDay: true, results: true, teams: true };
    expect((await settings()).body).toEqual({ switches: allOn, available: { ios: true, android: true } });

    await notify(player); // already on its way
    expect((await change({ challengesAndBookings: false }).expect(200)).body.switches).toEqual({
      ...allOn,
      challengesAndBookings: false,
    });
    await notify(player);
    await deliverPushes();
    expect(expo.to(token)).toEqual([]);
    expect(await prisma.notification.count({ where: { recipientUserId: player.user.id } })).toBe(2);

    const { body } = await change({ challengesAndBookings: true, matchDay: false, teams: false }).expect(200);
    expect(body.switches).toEqual({ ...allOn, matchDay: false, teams: false });
    await notify(player);
    await deliverPushes();
    expect(expo.to(token)).toHaveLength(1);
    await change({ everything: false }).expect(400);
  });

  it("says where push is on", async () => {
    env.PUSH_PLATFORMS = ["android"];
    const player = await registerTestUser(app);
    const { body } = await request(app)
      .get("/api/v1/notifications/push/settings")
      .set(authHeader(player.accessToken));
    expect(body.available).toEqual({ ios: false, android: true });
  });

  // ---- one account per phone ----

  it("stops the first account's pushes on a phone where someone else signs in", async () => {
    const [first, second] = [await registerTestUser(app), await registerTestUser(app)];
    const phone = await register(first);
    await notify(first); // still waiting when the other Player signs in
    await register(second, "ios", phone);
    await notify(first);
    await notify(second);
    await deliverPushes();
    expect(expo.to(phone).map(({ data }) => data.recipientUserId)).toEqual([second.user.id]);
  });

  it("gives a phone two accounts register at once to one of them", async () => {
    const accounts = [await registerTestUser(app), await registerTestUser(app)];
    const phone = newToken();
    await Promise.all(accounts.map((account) => register(account, "ios", phone)));
    for (const account of accounts) await notify(account);
    await deliverPushes();
    expect(expo.to(phone)).toHaveLength(1);
  });

  it("keeps what is on its way when the app opens again", async () => {
    const player = await registerTestUser(app);
    const phone = await register(player);
    await notify(player);
    await register(player, "ios", phone);
    await deliverPushes();
    expect(expo.to(phone)).toHaveLength(1);
  });

  it("stops the pushes on the phone that signs out, and no other", async () => {
    const player = await registerTestUser(app, { email: uniqueEmail("signs-out") });
    const { body } = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: player.user.email, password: "password123", surface: "mobile" })
      .expect(200);
    const phone = await register({ ...player, accessToken: body.accessToken });
    const tablet = await register(player);
    const someoneElses = await register(await registerTestUser(app));
    const signOut = (pushToken: string) =>
      request(app).post("/api/v1/auth/logout").send({ refreshToken: body.refreshToken, pushToken }).expect(204);

    await notify(player);
    await signOut(someoneElses);
    await signOut(phone);
    await deliverPushes();
    expect(expo.to(phone)).toEqual([]);
    expect(expo.to(tablet)).toHaveLength(1);
    expect(await prisma.pushDevice.count({ where: { token: someoneElses } })).toBe(1);
    // The signed-out app can't bring the phone back with the access token it still holds.
    await post({ ...player, accessToken: body.accessToken }, "/notifications/push/devices", {
      token: phone,
      platform: "ios",
    }).expect(401);
  });

  it("stops the pushes when the app signs out after its session has expired", async () => {
    const player = await registerTestUser(app);
    const phone = await register(player);
    const expired = jwt.sign({}, env.JWT_REFRESH_SECRET, {
      subject: player.user.id,
      jwtid: randomUUID(),
      expiresIn: -60,
    });
    await notify(player);
    await request(app).post("/api/v1/auth/logout").send({ refreshToken: expired, pushToken: phone }).expect(204);
    await deliverPushes();
    expect(expo.to(phone)).toEqual([]);
  });

  it("removes one phone on request, only the Player's own", async () => {
    const player = await registerTestUser(app);
    const phone = await register(player);
    await post(await registerTestUser(app), "/notifications/push/devices/remove", { token: phone }).expect(204);
    await notify(player);
    await deliverPushes();
    expect(expo.to(phone)).toHaveLength(1);
    await post(player, "/notifications/push/devices/remove", { token: phone }).expect(204);
    await notify(player);
    await deliverPushes();
    expect(expo.to(phone)).toHaveLength(1);
  });

  it("stops the pushes everywhere when the password changes, until the app opens again", async () => {
    const player = await registerTestUser(app);
    const { body: other } = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: player.user.email, password: "password123", surface: "mobile" })
      .expect(200);
    const lost = await register({ ...player, accessToken: other.accessToken });
    // Renewed, so its first access token still works for a few minutes.
    await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: other.refreshToken, surface: "mobile" })
      .expect(200);
    const kept = await register(player);
    await post(player, "/auth/change-password", {
      currentPassword: "password123",
      newPassword: "another-password",
    }).expect(200);

    const lostApp = { ...player, accessToken: other.accessToken };
    await request(app).get("/api/v1/users/me").set(authHeader(lostApp.accessToken)).expect(200);
    await post(lostApp, "/notifications/push/devices", { token: lost, platform: "ios" }).expect(401);
    await notify(player);
    await deliverPushes();
    expect(expo.messages).toEqual([]);

    await register(player, "ios", kept);
    await notify(player);
    await deliverPushes();
    expect(expo.to(kept)).toHaveLength(1);
    expect(expo.to(lost)).toEqual([]);
  });

  it("removes a phone where the app hasn't opened for 60 days", async () => {
    const player = await registerTestUser(app);
    const [old, recent] = [await register(player), await register(player)];
    const lastOpened = (token: string, days: number) =>
      prisma.pushDevice.update({ where: { token }, data: { lastSeenAt: fromNow(-days * 24 * HOUR) } });
    await lastOpened(old, 61);
    await lastOpened(recent, 59);
    await notify(player);
    await deliverPushes();
    expect(expo.to(old)).toEqual([]);
    expect(expo.to(recent)).toHaveLength(1);
  });

  it("refuses an address that isn't Expo's, and accounts that aren't a Player's", async () => {
    const player = await registerTestUser(app);
    for (const token of ["", "abc", "ExponentPushToken[]", `ExponentPushToken[${"a".repeat(300)}]`]) {
      await post(player, "/notifications/push/devices", { token, platform: "ios" }).expect(400);
    }
    const owner = await createTestUserWithRoles(app, ["PITCH_OWNER"]);
    await post(owner, "/notifications/push/devices", { token: newToken(), platform: "ios" }).expect(403);
  });

  // ---- switched off ----

  it("writes what there is to send where push is off, and leaves it for a process that has it on", async () => {
    env.PUSH_PLATFORMS = [];
    const player = await registerTestUser(app);
    const [iphone, android] = [await register(player), await register(player, "android")];
    await notify(player);
    await deliverPushes();
    expect(fetch).not.toHaveBeenCalled();

    env.PUSH_PLATFORMS = ["ios"];
    await deliverPushes();
    expect([expo.to(iphone).length, expo.to(android).length]).toEqual([1, 0]);
    env.PUSH_PLATFORMS = ["android"];
    await deliverPushes();
    expect([expo.to(iphone).length, expo.to(android).length]).toEqual([1, 1]);
  });

  it("writes pushes to the log in the local world, and never calls Expo", async () => {
    env.PUSH_LOG_ONLY = true;
    const warn = vi.spyOn(logger, "warn");
    const player = await registerTestUser(app);
    const phone = await register(player);
    await notify(player);
    await deliverPushes();
    await deliverPushes(at(fromNow(16 * MINUTE)));
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ to: phone, title: "Challenge Accepted" }),
      expect.any(String),
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  // ---- when Expo refuses, or can't be reached ----

  it("tries again later when Expo is down, and then sends it once", async () => {
    const player = await registerTestUser(app);
    const phone = await register(player);
    await notify(player);
    expo.refusal = () => new Response("down", { status: 503 });
    await deliverPushes();
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("fetch failed"));
    await deliverPushes(at(fromNow(MINUTE)));
    expo.refusal = () => undefined;
    await deliverPushes(at(fromNow(MINUTE))); // too soon
    expect(expo.to(phone)).toEqual([]);
    await deliverPushes(at(fromNow(10 * MINUTE)));
    await deliverPushes(at(fromNow(20 * MINUTE)));
    expect(expo.to(phone)).toHaveLength(1);
  });

  it("doesn't let one message Expo refuses hold up the others", async () => {
    const [player, ...others] = await Promise.all(Array.from({ length: 5 }, () => registerTestUser(app)));
    const foreign = await register(player!);
    const phones = await Promise.all(others.map((other) => register(other)));
    for (const account of [player!, ...others]) await notify(account);
    // An address of another app, which Expo answers for the whole request.
    expo.refusal = (messages) =>
      messages.some(({ to }) => to === foreign)
        ? Response.json({ errors: [{ code: "PUSH_TOO_MANY_EXPERIENCE_IDS" }] }, { status: 400 })
        : undefined;
    await deliverPushes();
    expect(phones.map((token) => expo.to(token).length)).toEqual([1, 1, 1, 1]);

    expo.refusal = () => undefined;
    await deliverPushes(at(fromNow(HOUR)));
    expect(expo.to(foreign)).toEqual([]);
  });

  it("never repeats a text that was taken back while Expo refused it", async () => {
    const players = await Promise.all([registerTestUser(app), registerTestUser(app)]);
    const phones = await Promise.all(players.map((player) => register(player)));
    for (const player of players) await notify(player);
    // As when a Host leaves: what they wrote is erased, also from others' notifications.
    const erase = () =>
      prisma.notification.updateMany({
        where: { recipientUserId: { in: players.map(({ user }) => user.id) } },
        data: { body: "Without the reason" },
      });
    expo.refusal = (messages) =>
      messages.length > 1
        ? erase().then(() => Response.json({ errors: [{ code: "VALIDATION_ERROR" }] }, { status: 400 }))
        : undefined;
    await deliverPushes();
    expect(phones.map((token) => expo.to(token).map(({ body }) => body))).toEqual([["Without the reason"], ["Without the reason"]]);
  });

  it("keeps the pushes it is still sorting out from another worker", async () => {
    const players = await Promise.all(Array.from({ length: 4 }, () => registerTestUser(app)));
    const phones = await Promise.all(players.map((player) => register(player)));
    for (const player of players) await notify(player);
    // Expo refuses every request with more than one message, and all of it takes longer than a claim lasts.
    let time = Date.now();
    const clock = () => new Date(time);
    let requests = 0;
    let otherWorker: Promise<void> | undefined;
    expo.refusal = (messages) => {
      time += 25_000;
      requests += 1;
      if (requests === 5) {
        return (otherWorker = deliverPushes(clock)).then(() => undefined);
      }
      return messages.length > 1
        ? Response.json({ errors: [{ code: "VALIDATION_ERROR" }] }, { status: 400 })
        : undefined;
    };
    await deliverPushes(clock);
    await otherWorker;
    expect(otherWorker).toBeDefined();
    expect(phones.map((token) => expo.to(token).length)).toEqual([1, 1, 1, 1]);
  });

  it("deletes a phone Expo says is gone, at once or in the receipt", async () => {
    const player = await registerTestUser(app);
    const [gone, goneLater, reopened, fine] = [
      await register(player),
      await register(player),
      await register(player),
      await register(player),
    ];
    expo.ticketFor = ({ to }) => (to === gone ? notRegistered : { status: "ok", id: to });
    expo.receiptFor = (id) => ([goneLater, reopened].includes(id) ? notRegistered : { status: "ok" });
    await notify(player);
    await deliverPushes();
    const saved = async () => {
      const devices = await prisma.pushDevice.findMany({ where: { userId: player.user.id } });
      return new Set(devices.map(({ token }) => token));
    };
    expect(await saved()).toEqual(new Set([goneLater, reopened, fine]));

    await deliverPushes(at(fromNow(14 * MINUTE)));
    expect(expo.receiptRequests).toEqual([]);
    await register(player, "ios", reopened);
    await deliverPushes(at(fromNow(16 * MINUTE)));
    expect(await saved()).toEqual(new Set([reopened, fine]));
  });

  it("asks for a receipt until Expo has it, for a day at most", async () => {
    const player = await registerTestUser(app);
    const [known, unknown] = [await register(player), await register(player)];
    expo.ticketFor = ({ to }) => ({ status: "ok", id: to });
    expo.receiptFor = (id) => (id === known ? { status: "ok" } : undefined);
    await notify(player);
    await deliverPushes();
    for (const minutes of [16, 32, 25 * 60, 26 * 60]) await deliverPushes(at(fromNow(minutes * MINUTE)));
    expect(expo.receiptRequests.map((ids) => new Set(ids))).toEqual([
      new Set([known, unknown]),
      new Set([unknown]),
      new Set([unknown]),
    ]);
    expect(expo.messages).toHaveLength(2);
  });
});
