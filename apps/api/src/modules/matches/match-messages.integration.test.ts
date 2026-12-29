/** Who is told about a match before kick-off, and when (Spec 22, #323). */

import type { MatchReplyAnswer } from "@footconnect/shared";
import type { Job, Queue } from "bullmq";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "../../lib/prisma";
import * as queue from "../../lib/queue";
import { withTransaction } from "../../lib/transaction";
import { drainOutbox } from "../../test/integration-helpers";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
  saveTestLineup,
  submitTestLineup,
  type TestTeam,
} from "../../test/match-world";
import { handleLifecycleJob, reconcileLifecycleDeadlines } from "../../workers/lifecycle.worker";
import * as notificationsService from "../notifications/notifications.service";
import * as matchesService from "./matches.service";
import { setReply } from "./replies/replies.service";

const HOUR_MS = 3_600_000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR_MS);
const hoursBefore = (date: Date, hours: number) => new Date(date.getTime() - hours * HOUR_MS);
/** A Tuesday at 20:00 in Algiers, two to three weeks away. */
const tuesday = new Date();
tuesday.setUTCDate(tuesday.getUTCDate() + 14 + ((9 - tuesday.getUTCDay()) % 7));
tuesday.setUTCHours(19, 0, 0, 0);

afterAll(clearMatchWorld);

/** Two Teams of six and their match, scheduled long before it starts unless told otherwise. */
async function world(startAt = tuesday, scheduledAt = hoursBefore(startAt, 72)) {
  const [home, away] = await Promise.all([0, 1].map(async () => createTestTeam(await createTestPlayers(6))));
  const matchId = await createTestMatch(home!, away!, { startAt, status: "SCHEDULED" });
  const match = await prisma.match.update({
    where: { id: matchId },
    data: { createdAt: scheduledAt },
    include: { homeTeam: true, awayTeam: true },
  });
  return { home: home!, away: away!, match, matchId };
}

/** The same Teams, their match scheduled the way a confirmed Booking does it. */
async function scheduled(startAt: Date) {
  const { home, away, match } = await world(startAt);
  await prisma.match.delete({ where: { id: match.id } });
  const { id } = await withTransaction((tx) =>
    matchesService.scheduleFromConfirmedBooking(
      {
        bookingId: match.bookingId,
        homeTeamId: home.id,
        awayTeamId: away.id,
        pitchOwnerId: match.pitchOwnerId,
        startAt,
        endAt: match.endAt,
        format: "FIVE_A_SIDE",
      },
      tx,
    ),
  );
  return { home, away, match, matchId: id };
}

const answer = (matchId: string, team: TestTeam, userId: string, reply: MatchReplyAnswer) =>
  prisma.matchReply.create({
    data: { matchId, teamId: team.id, userId, setById: userId, answer: reply },
  });

const leave = (team: TestTeam, userId: string) =>
  prisma.teamMembership.update({
    where: { teamId_userId: { teamId: team.id, userId } },
    data: { status: "LEFT" },
  });

/** The Pitch Owner's cancellation, unless a Team's Captain is given. */
const cancel = (bookingId: string, by?: { team: TestTeam; userId: string }) =>
  withTransaction((tx) =>
    matchesService.cancelMatchByBookingId(
      bookingId,
      { cancelledByUserId: by?.userId ?? "the-pitch-owner", responsibleTeamId: by?.team.id ?? null },
      tx,
    ),
  );

/** Hands the captaincy over. The match keeps the Captain it was scheduled with. */
async function transfer(team: TestTeam, toUserId: string): Promise<void> {
  const member = (userId: string) => ({ teamId_userId: { teamId: team.id, userId } });
  await prisma.teamMembership.update({ where: member(team.captainId), data: { role: "MEMBER" } });
  await prisma.teamMembership.update({ where: member(toUserId), data: { role: "CAPTAIN" } });
}

/** Everyone who got this type of message about the match, once per message. */
async function recipients(matchId: string, type: string): Promise<string[]> {
  const rows = await prisma.notification.findMany({
    where: { resourceId: matchId, type },
  });
  return rows.map((row) => row.recipientUserId).sort();
}

const bodies = async (matchId: string, type: string) =>
  new Set(
    (
      await prisma.notification.findMany({
        where: { resourceId: matchId, type },
      })
    ).map((n) => n.body),
  );

const players = (...groups: string[][]) => groups.flat().sort();

describe("when the match is scheduled", () => {
  it("asks every Player but the two Captains, once", async () => {
    const { home, away, match, matchId } = await scheduled(tuesday);
    await drainOutbox(hoursBefore(tuesday, 72));
    await drainOutbox(hoursBefore(tuesday, 72));

    expect(await recipients(matchId, "MATCH_SCHEDULED")).toEqual(
      players(home.playerIds.slice(1), away.playerIds.slice(1)),
    );
    expect(await bodies(matchId, "MATCH_SCHEDULED")).toEqual(
      new Set([
        `${match.awayTeam.name}, Tue 20:00 at Test Pitch. Are you in?`,
        `${match.homeTeam.name}, Tue 20:00 at Test Pitch. Are you in?`,
      ]),
    );
  });

  it("gives the date when the match is six days away or more", async () => {
    const { matchId } = await scheduled(tuesday);
    await drainOutbox(hoursBefore(tuesday, 6 * 24));
    expect([...(await bodies(matchId, "MATCH_SCHEDULED"))][0]).toContain(
      `, Tue ${tuesday.getUTCDate()} ${tuesday.toLocaleString("en-GB", { month: "short", timeZone: "UTC" })} 20:00 at`,
    );
  });

  it("asks the Players in the Teams when it is sent, and nobody after kick-off", async () => {
    const { home, matchId } = await scheduled(tuesday);
    const [, gone] = home.playerIds as [string, string];
    await leave(home, gone);
    await drainOutbox(hoursBefore(tuesday, 72));
    expect(await recipients(matchId, "MATCH_SCHEDULED")).not.toContain(gone);

    const late = await scheduled(tuesday);
    await drainOutbox(tuesday);
    expect(await recipients(late.matchId, "MATCH_SCHEDULED")).toEqual([]);
  });

  it("queues both reminders, but none for 24 hours before a match that is 6 hours away", async () => {
    const enqueue = vi.spyOn(queue, "tryEnqueueLifecycleJob").mockResolvedValue(null);
    const jobs = (id: string) =>
      enqueue.mock.calls.filter(([, resourceId]) => resourceId === id).map(([name, , at]) => [name, at]);

    const far = inHours(48);
    const farJobs = jobs((await scheduled(far)).matchId);
    expect(farJobs).toContainEqual(["reply-reminder", hoursBefore(far, 24)]);
    expect(farJobs).toContainEqual(["match-reminder", hoursBefore(far, 2)]);

    const nearJobs = jobs((await scheduled(inHours(6))).matchId).map(([name]) => name);
    expect(nearJobs).toContain("match-reminder");
    expect(nearJobs).not.toContain("reply-reminder");
  });
});

describe("24 hours before", () => {
  const dueAt = hoursBefore(tuesday, 24);

  it("asks the Players with no Reply again and gives each Captain their own Team's counts, once", async () => {
    const { home, away, match, matchId } = await world();
    const [captain, yes, no, gone] = home.playerIds as [string, string, string, string];
    await Promise.all([
      answer(matchId, home, captain, "IN"),
      answer(matchId, home, yes, "IN"),
      answer(matchId, home, no, "OUT"),
      answer(matchId, home, gone, "IN"),
    ]);
    await leave(home, gone);

    await matchesService.sendReplyReminder(matchId, () => new Date(dueAt.getTime() - 1));
    expect(await recipients(matchId, "MATCH_REPLY_REMINDER")).toEqual([]);

    await Promise.all([1, 2].map(() => matchesService.sendReplyReminder(matchId, () => dueAt)));
    await matchesService.sendReplyReminder(matchId, () => hoursBefore(tuesday, 3));

    expect(await recipients(matchId, "MATCH_REPLY_REMINDER")).toEqual(
      players(home.playerIds.slice(4), away.playerIds),
    );
    expect(await bodies(matchId, "MATCH_REPLY_REMINDER")).toContain(
      `${match.awayTeam.name}, Tue 20:00 at Test Pitch. Are you in?`,
    );
    const counts = await prisma.notification.findMany({
      where: { resourceId: matchId, type: "MATCH_REPLIES" },
    });
    expect(new Map(counts.map((n) => [n.recipientUserId, n.body]))).toEqual(
      new Map([
        [home.captainId, "2 in, 1 out, 2 no reply for Tuesday"],
        [away.captainId, "0 in, 0 out, 6 no reply for Tuesday"],
      ]),
    );
    expect(counts).toHaveLength(2);
  });

  it("gives the counts to the new Captain once the match's Captain has left the Team", async () => {
    const { home, away, matchId } = await world();
    const next = home.playerIds[1]!;
    await transfer(home, next);
    await leave(home, home.captainId);
    await matchesService.sendReplyReminder(matchId, () => dueAt);
    expect(await recipients(matchId, "MATCH_REPLIES")).toEqual(players([next, away.captainId]));
  });

  it("asks a Player of both Teams once", async () => {
    const { home, away, matchId } = await world();
    const shared = home.playerIds[1]!;
    await prisma.teamMembership.create({
      data: { teamId: away.id, userId: shared },
    });
    await matchesService.sendReplyReminder(matchId, () => dueAt);
    expect(await recipients(matchId, "MATCH_REPLY_REMINDER")).toEqual(
      players(home.playerIds, away.playerIds),
    );
  });

  it.each([
    ["was scheduled less than 30 hours before kick-off", hoursBefore(tuesday, 29.9), dueAt],
    ["is 2 hours away, when the match reminder is sent", hoursBefore(tuesday, 72), hoursBefore(tuesday, 2)],
  ])("sends nothing when the match %s", async (_when, scheduledAt, now) => {
    const { matchId } = await world(tuesday, scheduledAt);
    await matchesService.sendReplyReminder(matchId, () => now);
    expect(await prisma.notification.count({ where: { resourceId: matchId } })).toBe(0);
  });
});

describe("2 hours before", () => {
  it("tells everyone who isn't Out, once, and nobody from kick-off on", async () => {
    const { home, away, matchId } = await world();
    const out = home.playerIds[1]!;
    await answer(matchId, home, out, "OUT");

    await matchesService.sendMatchReminder(matchId, () => tuesday);
    expect(await recipients(matchId, "MATCH_REMINDER")).toEqual([]);

    await Promise.all(
      [1, 2].map(() => matchesService.sendMatchReminder(matchId, () => hoursBefore(tuesday, 2))),
    );
    expect(await recipients(matchId, "MATCH_REMINDER")).toEqual(
      players(
        home.playerIds.filter((id) => id !== out),
        away.playerIds,
      ),
    );
    expect(await bodies(matchId, "MATCH_REMINDER")).toEqual(new Set(["Kick-off at 20:00, Test Pitch"]));
  });
});

describe("after a restart", () => {
  it("queues again what is still to be sent, and sends a late message once", async () => {
    const { matchId, match } = await world();
    const add = vi.fn(async (_name: string, _data: unknown, options: { jobId: string }) => ({
      id: options.jobId,
    }));
    const queued = async (now: Date) => {
      const { deadlines } = await reconcileLifecycleDeadlines(now, {
        add,
      } as unknown as Queue<queue.LifecycleJobData>);
      return deadlines
        .filter((d) => d.resourceId === matchId && ["reply-reminder", "match-reminder"].includes(d.jobName))
        .map(({ jobName, deadlineIso }) => [jobName, deadlineIso]);
    };
    const replyJob = ["reply-reminder", hoursBefore(tuesday, 24).toISOString()];
    const matchJob = ["match-reminder", hoursBefore(tuesday, 2).toISOString()];
    expect(await queued(hoursBefore(tuesday, 10))).toEqual([replyJob, matchJob]);
    expect(await queued(hoursBefore(tuesday, 1))).toEqual([matchJob]);
    expect(await queued(tuesday)).toEqual([]);
    await cancel(match.bookingId);
    expect(await queued(hoursBefore(tuesday, 10))).toEqual([]);
  });

  it("goes by the real time when a job runs late", async () => {
    const { matchId, home, away } = await world(inHours(1));
    const run = (jobName: queue.LifecycleJobName, hours: number) =>
      handleLifecycleJob({
        data: { jobName, resourceId: matchId, deadlineIso: inHours(1 - hours).toISOString() },
      } as Job<queue.LifecycleJobData>);
    await run("reply-reminder", 24);
    await run("match-reminder", 2);
    await run("match-reminder", 2);
    expect(await recipients(matchId, "MATCH_REPLY_REMINDER")).toEqual([]);
    expect(await recipients(matchId, "MATCH_REMINDER")).toEqual(players(home.playerIds, away.playerIds));
  });
});

describe("when the match is cancelled", () => {
  it("tells the Players who were asked and aren't Out, and sends no later reminder", async () => {
    const { home, away, match, matchId } = await scheduled(tuesday);
    await drainOutbox(hoursBefore(tuesday, 72));
    const [, out, gone] = home.playerIds as [string, string, string];
    await answer(matchId, home, out, "OUT");
    await leave(home, gone);
    const [neverAsked] = (await createTestPlayers(1)) as [string];
    await prisma.teamMembership.create({
      data: { teamId: home.id, userId: neverAsked },
    });

    await cancel(match.bookingId);
    await drainOutbox(hoursBefore(tuesday, 72));

    expect(await recipients(matchId, "MATCH_CANCELLED")).toEqual(
      players(home.playerIds.slice(3), away.playerIds.slice(1)),
    );
    expect(await bodies(matchId, "MATCH_CANCELLED")).toContain(
      `${match.awayTeam.name}, Tue 20:00 at Test Pitch, is cancelled.`,
    );

    await matchesService.sendReplyReminder(matchId, () => hoursBefore(tuesday, 24));
    await matchesService.sendMatchReminder(matchId, () => hoursBefore(tuesday, 2));
    expect(await recipients(matchId, "MATCH_REPLY_REMINDER")).toEqual([]);
    expect(await recipients(matchId, "MATCH_REMINDER")).toEqual([]);
  });

  it('tells whoever "Booking cancelled" doesn\'t, after a new Captain cancels', async () => {
    const { home, away, match, matchId } = await scheduled(tuesday);
    await drainOutbox(hoursBefore(tuesday, 72));
    const next = home.playerIds[1]!;
    await transfer(home, next);
    const joinedAndIn = (await createTestPlayers(1))[0]!;
    await prisma.teamMembership.create({ data: { teamId: away.id, userId: joinedAndIn } });
    await answer(matchId, away, joinedAndIn, "IN");

    await cancel(match.bookingId, { team: home, userId: next });
    await drainOutbox(hoursBefore(tuesday, 72));
    expect(await recipients(matchId, "MATCH_CANCELLED")).toEqual(
      players(
        home.playerIds.filter((id) => id !== next),
        away.playerIds.slice(1),
        [joinedAndIn],
      ),
    );
  });

  it("says nothing at all to Players who hadn't been asked yet", async () => {
    const { match, matchId } = await scheduled(tuesday);
    await cancel(match.bookingId);
    await drainOutbox(hoursBefore(tuesday, 72));
    expect(await prisma.notification.count({ where: { resourceId: matchId } })).toBe(0);
  });

  it("isn't blocked by the first message going out while a Player's account is being deleted", async () => {
    const { home, match, matchId } = await scheduled(tuesday);

    const sending = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${home.playerIds[1]!} FOR UPDATE`;
      const sent = drainOutbox(hoursBefore(tuesday, 72));
      await new Promise((resolve) => setTimeout(resolve, 300));
      await matchesService.cancelMatchByBookingId(
        match.bookingId,
        { cancelledByUserId: "the-pitch-owner", responsibleTeamId: null },
        tx,
      );
      return { sent };
    });
    await sending.sent;

    expect(await prisma.notification.count({ where: { resourceId: matchId } })).toBe(0);
    const events = await prisma.notificationOutbox.findMany({
      where: { eventKey: `match:scheduled:${matchId}` },
    });
    expect(events.map((event) => event.attemptCount)).toEqual([0]);
  });
});

describe("when a Player goes Out", () => {
  const outMessages = (matchId: string) =>
    prisma.notification.findMany({
      where: { resourceId: matchId, type: "MATCH_PLAYER_OUT" },
    });

  it("tells the Captain if they're in the saved Lineup, each time they go Out", async () => {
    const { home, matchId } = await world(inHours(48));
    await saveTestLineup(home, inHours(-1), { playerIds: home.playerIds.slice(0, 5) });
    const [, starter, , , , bench] = home.playerIds as [string, string, string, string, string, string];

    await setReply(bench, matchId, home.id, bench, "OUT");
    expect(await outMessages(matchId)).toEqual([]);

    await setReply(starter, matchId, home.id, starter, "OUT");
    await setReply(starter, matchId, home.id, starter, "OUT");
    expect(await outMessages(matchId)).toMatchObject([
      { recipientUserId: home.captainId, body: "Player 2 is out. They were in your Lineup." },
    ]);

    await setReply(starter, matchId, home.id, starter, "IN");
    await setReply(starter, matchId, home.id, starter, "OUT");
    expect(await outMessages(matchId)).toHaveLength(2);
  });

  it("goes by the Lineup set for the match once there is one", async () => {
    const { home, matchId } = await world(inHours(48));
    const [, saved, , , , submitted] = home.playerIds as [string, string, string, string, string, string];
    await saveTestLineup(home, inHours(-1), { playerIds: home.playerIds.slice(0, 5) });
    await submitTestLineup(
      matchId,
      home,
      home.playerIds.filter((id) => id !== saved),
    );

    await setReply(saved, matchId, home.id, saved, "OUT");
    expect(await outMessages(matchId)).toEqual([]);
    await setReply(submitted, matchId, home.id, submitted, "OUT");
    expect(await outMessages(matchId)).toHaveLength(1);
  });

  it("doesn't tell the Captain about themselves, or what they answered for a Player", async () => {
    const { home, matchId } = await world(inHours(48));
    await saveTestLineup(home, inHours(-1));
    await setReply(home.captainId, matchId, home.id, home.playerIds[1]!, "OUT");
    await setReply(home.captainId, matchId, home.id, home.captainId, "OUT");
    expect(await outMessages(matchId)).toEqual([]);
  });

  it("tells the other Captain when a Player of both Teams is In for one", async () => {
    const { home, away, matchId } = await world(inHours(48));
    const shared = home.playerIds[1]!;
    await prisma.teamMembership.create({
      data: { teamId: away.id, userId: shared },
    });
    await saveTestLineup(home, inHours(-1));
    await setReply(shared, matchId, away.id, shared, "IN");
    expect(await outMessages(matchId)).toMatchObject([{ recipientUserId: home.captainId }]);
  });

  it("forgets it when the Player deletes their account", async () => {
    const { home, matchId } = await world(inHours(48));
    await saveTestLineup(home, inHours(-1));
    const player = home.playerIds[1]!;
    await setReply(player, matchId, home.id, player, "OUT");
    expect(await outMessages(matchId)).toHaveLength(1);
    await withTransaction((tx) => notificationsService.deleteNotificationsOf(player, tx));
    expect(await outMessages(matchId)).toEqual([]);
    expect(await prisma.notificationOutbox.count({ where: { eventKey: { contains: player } } })).toBe(0);
  });
});
