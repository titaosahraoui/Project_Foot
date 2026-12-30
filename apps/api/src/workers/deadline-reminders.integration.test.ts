/** The four reminders before a deadline (Spec 21, #316). */

import type { Job, Queue } from "bullmq";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "../lib/prisma";
import * as queue from "../lib/queue";
import * as bookingsService from "../modules/bookings/bookings.service";
import * as matchesService from "../modules/matches/matches.service";
import * as matchmakingService from "../modules/matchmaking/matchmaking.service";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
} from "../test/match-world";
import { handleLifecycleJob, reconcileLifecycleDeadlines } from "./lifecycle.worker";

const HOUR_MS = 3_600_000;
const hoursBefore = (date: Date, hours: number) => new Date(date.getTime() - hours * HOUR_MS);
/** Sunday 21:30 in Algiers. */
const sunday = new Date("2027-03-07T20:30:00.000Z");

/** Two Teams with an accepted challenge and a confirmed Booking, its match over one hour after `startAt`. */
async function world(startAt: Date) {
  const [home, away] = await Promise.all(
    [0, 1].map(async () => createTestTeam(await createTestPlayers(1))),
  );
  const matchId = await createTestMatch(home!, away!, { startAt });
  const match = await prisma.match.findUniqueOrThrow({
    where: { id: matchId },
    include: { booking: true, homeTeam: true, awayTeam: true },
  });
  return { home: home!, away: away!, match, booking: match.booking, challengeId: match.booking.challengeId! };
}

interface Waiting {
  id: string;
  recipientId: string;
  title: string;
  body: string;
  /** The recipient does what the reminder asks. */
  act: (now: Date) => Promise<unknown>;
}

interface Reminder {
  type: string;
  jobName: queue.LifecycleJobName;
  hours: number;
  /** Something that waits for one person from `from` until `deadline`. */
  waiting: (from: Date, deadline: Date) => Promise<Waiting>;
  send: (id: string, now: Date) => Promise<unknown>;
}

const reminders: Reminder[] = [
  {
    type: "CHALLENGE_REMINDER",
    jobName: "challenge-reminder",
    hours: 2,
    send: (id, now) => matchmakingService.sendChallengeReminder(id, () => now),
    async waiting(from, deadline) {
      const { away, match, booking, challengeId } = await world(hoursBefore(deadline, -4));
      await prisma.booking.delete({ where: { id: booking.id } });
      await prisma.matchChallenge.update({
        where: { id: challengeId },
        data: { status: "PENDING", createdAt: from, responseDeadline: deadline },
      });
      return {
        id: challengeId,
        recipientId: away.captainId,
        title: "Answer a challenge",
        body: `${match.homeTeam.name} challenged your Team. Answer by Sunday 21:30.`,
        act: (now) => matchmakingService.declineChallenge(away.captainId, challengeId, now),
      };
    },
  },
  {
    type: "BOOKING_REMINDER",
    jobName: "challenge-reminder",
    hours: 2,
    send: (id, now) => matchmakingService.sendChallengeReminder(id, () => now),
    async waiting(from, deadline) {
      const { home, match, booking, challengeId } = await world(hoursBefore(deadline, -2));
      await prisma.booking.update({ where: { id: booking.id }, data: { status: "DECLINED" } });
      await prisma.matchChallenge.update({
        where: { id: challengeId },
        data: { respondedAt: from, bookingDeadline: deadline },
      });
      return {
        id: challengeId,
        recipientId: home.captainId,
        title: "Book a Pitch",
        body: `Your match against ${match.awayTeam.name} has no Pitch yet. Request a Booking by Sunday 21:30.`,
        act: () =>
          prisma.booking.update({ where: { id: booking.id }, data: { status: "PENDING_OWNER_CONFIRMATION" } }),
      };
    },
  },
  {
    type: "BOOKING_REQUEST_REMINDER",
    jobName: "booking-request-reminder",
    hours: 1,
    send: (id, now) => bookingsService.sendBookingRequestReminder(id, () => now),
    async waiting(from, deadline) {
      const { match, booking } = await world(hoursBefore(deadline, -2));
      await prisma.match.delete({ where: { id: match.id } });
      await prisma.booking.update({
        where: { id: booking.id },
        data: { status: "PENDING_OWNER_CONFIRMATION", createdAt: from, ownerResponseDeadline: deadline },
      });
      return {
        id: booking.id,
        recipientId: match.pitchOwnerId,
        title: "Answer a Booking request",
        body: `${match.homeTeam.name} vs ${match.awayTeam.name} at Test Pitch. Answer by Sunday 21:30.`,
        act: (now) => bookingsService.declineBooking(match.pitchOwnerId, booking.id, now),
      };
    },
  },
  {
    type: "SCORE_REMINDER",
    jobName: "score-reminder",
    hours: 12,
    send: (id, now) => matchesService.sendScoreReminders(id, () => now),
    async waiting(_from, deadline) {
      const { home, away, match } = await world(hoursBefore(deadline, 49));
      // The home Team's score is in, so only the away Captain has one to submit.
      await matchesService.submitResult(home.captainId, match.id, { homeScore: 3, awayScore: 1 }, undefined, hoursBefore(deadline, 47));
      return {
        id: match.id,
        recipientId: away.captainId,
        title: "Submit the score",
        body: `Submit the score of your match against ${match.homeTeam.name} by Sunday 21:30.`,
        act: (now) => matchesService.submitResult(away.captainId, match.id, { homeScore: 3, awayScore: 1 }, undefined, now),
      };
    },
  },
];

const sent = (id: string) =>
  prisma.notification.findMany({ where: { resourceId: id, type: { endsWith: "_REMINDER" } } });

afterAll(clearMatchWorld);

describe.each(reminders)("$type", ({ type, jobName, hours, waiting, send }) => {
  const remindAt = hoursBefore(sunday, hours);

  it("reaches one person once, from its time on", async () => {
    const { id, recipientId, title, body } = await waiting(hoursBefore(sunday, 24), sunday);

    await send(id, new Date(remindAt.getTime() - 1));
    expect(await sent(id)).toEqual([]);

    await Promise.all([send(id, remindAt), send(id, remindAt)]);
    await send(id, hoursBefore(sunday, 0.5));
    expect(await sent(id)).toMatchObject([{ type, recipientUserId: recipientId, title, body }]);
  });

  it("isn't sent once the action is done", async () => {
    const { id, act } = await waiting(hoursBefore(sunday, 24), sunday);
    await act(new Date(remindAt.getTime() - 1));
    await send(id, remindAt);
    expect(await sent(id)).toEqual([]);
  });

  it("isn't sent once the deadline has passed", async () => {
    const { id } = await waiting(hoursBefore(sunday, 24), sunday);
    await send(id, sunday);
    expect(await sent(id)).toEqual([]);
  });

  it("isn't sent by a job that runs after the deadline, however late", async () => {
    const past = hoursBefore(new Date(), 1);
    const { id } = await waiting(hoursBefore(past, 24), past);
    const data = { jobName, resourceId: id, deadlineIso: hoursBefore(past, hours).toISOString() };
    await handleLifecycleJob({ data } as Job<queue.LifecycleJobData>);
    expect(await sent(id)).toEqual([]);
  });

  it("is queued again when the worker starts, unless its deadline has passed", async () => {
    const { id } = await waiting(hoursBefore(sunday, 24), sunday);
    const add = vi.fn(async (_name: string, _data: unknown, options: { jobId: string }) => ({ id: options.jobId }));
    const queued = async (now: Date) => {
      const { deadlines } = await reconcileLifecycleDeadlines(now, { add } as unknown as Queue<queue.LifecycleJobData>);
      return deadlines.filter((d) => d.resourceId === id && d.jobName === jobName).map((d) => d.deadlineIso);
    };
    expect(await queued(hoursBefore(sunday, 0.5))).toEqual([remindAt.toISOString()]);
    expect(await queued(sunday)).toEqual([]);
  });
});

it.each(reminders.filter(({ type }) => type !== "SCORE_REMINDER"))(
  "$type isn't sent when the whole time to act is under 4 hours",
  async ({ waiting, send }) => {
    const { id } = await waiting(new Date(hoursBefore(sunday, 4).getTime() + 1), sunday);
    await send(id, hoursBefore(sunday, 0.5));
    expect(await sent(id)).toEqual([]);
  },
);

it("sends no reminder to someone who can't act: an archived Team, or a deleted Captain", async () => {
  const [challenge, , , score] = await Promise.all(reminders.map((r) => r.waiting(hoursBefore(sunday, 24), sunday)));
  await prisma.team.updateMany({
    where: { members: { some: { userId: challenge!.recipientId } } },
    data: { status: "ARCHIVED" },
  });
  await prisma.user.update({ where: { id: score!.recipientId }, data: { deletedAt: new Date() } });

  await matchmakingService.sendChallengeReminder(challenge!.id, () => hoursBefore(sunday, 1));
  await matchesService.sendScoreReminders(score!.id, () => hoursBefore(sunday, 1));
  expect([...(await sent(challenge!.id)), ...(await sent(score!.id))]).toEqual([]);
});

it("queues each reminder as the challenge, the Booking and the match come to be", async () => {
  // Real dates: the database stamps each row's creation, which decides whether there is a reminder.
  const now = new Date();
  const kickOff = new Date(new Date(hoursBefore(now, -72)).setUTCHours(18, 0, 0, 0));
  const { home, away, match, booking, challengeId } = await world(kickOff);
  const { pitchId } = booking;
  const windows = await prisma.matchChallenge.findUniqueOrThrow({ where: { id: challengeId } });
  const { challengerAvailabilityId, opponentAvailabilityId } = windows;
  await prisma.matchChallenge.delete({ where: { id: challengeId } });
  await prisma.teamAvailability.updateMany({
    where: { id: { in: [challengerAvailabilityId, opponentAvailabilityId] } },
    data: { status: "OPEN" },
  });
  await prisma.pitch.update({ where: { id: pitchId }, data: { isActive: true } });
  await prisma.pitchAvailabilityRule.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({ pitchId, dayOfWeek, startMinute: 0, endMinute: 1440 })),
  });
  const { id: gameOptionId } = await prisma.gameOption.create({
    data: { pitchId, format: "FIVE_A_SIDE", durationMinutes: 60, priceAmountMinor: 400000, currency: "DZD" },
  });
  const enqueue = vi.spyOn(queue, "tryEnqueueLifecycleJob").mockResolvedValue(null);

  const challenge = await matchmakingService.createChallenge(
    home.captainId,
    { challengerAvailabilityId, opponentAvailabilityId },
    now,
    `reminders-${challengeId}`,
  );
  const { bookingDeadline } = await matchmakingService.acceptChallenge(away.captainId, challenge.id, now);
  const request = await bookingsService.createBooking(
    home.captainId,
    { challengeId: challenge.id, pitchId, gameOptionId, startAt: kickOff.toISOString() },
    undefined,
    now,
  );
  await bookingsService.confirmBooking(match.pitchOwnerId, request.id, now);
  const scheduled = await prisma.match.findUniqueOrThrow({ where: { bookingId: request.id } });

  expect(enqueue).toHaveBeenCalledWith("challenge-reminder", challenge.id, hoursBefore(new Date(challenge.responseDeadline), 2));
  expect(enqueue).toHaveBeenCalledWith("challenge-reminder", challenge.id, hoursBefore(new Date(bookingDeadline!), 2));
  expect(enqueue).toHaveBeenCalledWith("booking-request-reminder", request.id, hoursBefore(new Date(request.ownerResponseDeadline), 1));
  expect(enqueue).toHaveBeenCalledWith("score-reminder", scheduled.id, hoursBefore(scheduled.endAt, -36));
});
