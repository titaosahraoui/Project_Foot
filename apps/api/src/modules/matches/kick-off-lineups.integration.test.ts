/** What a match keeps when a Captain submitted no Lineup (Spec 17, #238). */

import type { MatchReplyAnswer, MatchStatus } from "@prisma/client";
import type { Queue } from "bullmq";
import { afterAll, describe, expect, it, vi } from "vitest";
import { prisma } from "../../lib/prisma";
import * as queue from "../../lib/queue";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
  saveTestLineup,
  submitTestLineup,
  verifyTestMatch,
  type TestTeam,
} from "../../test/match-world";
import { reconcileLifecycleDeadlines } from "../../workers/lifecycle.worker";
import { SUPPORTED_FORMATIONS } from "../teams/lineup-rules";
import * as matchesService from "./matches.service";

const kickOff = new Date("2026-11-10T18:00:00.000Z");
const before = (minutes: number) => new Date(kickOff.getTime() - minutes * 60_000);
const newTeam = async () => createTestTeam(await createTestPlayers(5));

async function fixture(status: MatchStatus = "SCHEDULED") {
  const [home, away] = await Promise.all([newTeam(), newTeam()]);
  const matchId = await createTestMatch(home, away, { startAt: kickOff, status });
  return { home, away, matchId };
}

const kept = async (matchId: string, team: TestTeam) =>
  prisma.matchLineupSnapshot.findMany({
    where: { matchId, teamId: team.id },
    include: { players: { orderBy: { sortOrder: "asc" } } },
  });

const leaveTeam = (team: TestTeam, userId: string) =>
  prisma.teamMembership.update({
    where: { teamId_userId: { teamId: team.id, userId } },
    data: { status: "LEFT" },
  });

const reply = (matchId: string, team: TestTeam, userIds: string[], answer: MatchReplyAnswer) =>
  prisma.matchReply.createMany({
    data: userIds.map((userId) => ({ matchId, teamId: team.id, userId, answer, setById: userId })),
  });

afterAll(clearMatchWorld);

describe("the Lineup at kick-off", () => {
  it("keeps the saved Lineup of a Team that submitted none", async () => {
    const { home, away, matchId } = await fixture();
    await saveTestLineup(home, before(60));

    const result = await matchesService.keepLineupsAtKickOff(matchId, kickOff);

    expect(result).toEqual({ keptTeamIds: [home.id] });
    const [snapshot, ...others] = await kept(matchId, home);
    expect(others).toHaveLength(0);
    expect(snapshot).toMatchObject({
      source: "SAVED_LINEUP",
      version: 1,
      isCurrent: true,
      submittedById: home.captainId,
      formationCode: "1-2-1",
    });
    expect(snapshot!.players.map((p) => [p.userId, p.positionCode, p.sortOrder])).toEqual(
      ["GK", "LB", "RB", "CM", "ST"].map((position, i) => [home.playerIds[i], position, i]),
    );
    expect(await kept(matchId, away)).toHaveLength(0);
  });

  it("leaves a Lineup the Captain submitted alone", async () => {
    const { home, matchId } = await fixture();
    await saveTestLineup(home, before(60));
    await submitTestLineup(matchId, home);

    expect(await matchesService.keepLineupsAtKickOff(matchId, kickOff)).toEqual({ keptTeamIds: [] });
    expect((await kept(matchId, home)).map((s) => s.source)).toEqual(["CAPTAIN"]);
  });

  it("does nothing before kick-off", async () => {
    const { home, matchId } = await fixture();
    await saveTestLineup(home, before(60));

    await matchesService.keepLineupsAtKickOff(matchId, new Date(kickOff.getTime() - 1));
    expect(await kept(matchId, home)).toHaveLength(0);
  });

  it.each([
    ["at kick-off", 0, 0],
    ["during the match", -30, 0],
    ["a minute before kick-off", 1, 1],
  ])("a saved Lineup last changed %s: %i minutes before, %i kept", async (_, minutes, count) => {
    const { home, matchId } = await fixture();
    await saveTestLineup(home, before(minutes));

    // The job can run late, long after the change.
    await matchesService.keepLineupsAtKickOff(matchId, before(-180));
    expect(await kept(matchId, home)).toHaveLength(count);
  });

  it("waits for a save under way at kick-off, then doesn't use it", async () => {
    const { home, matchId } = await fixture();
    await saveTestLineup(home, before(60));

    const keeping = await prisma.$transaction(async (tx) => {
      await tx.teamLineup.update({
        where: { teamId_format: { teamId: home.id, format: "FIVE_A_SIDE" } },
        data: { updatedAt: kickOff },
      });
      const result = matchesService.keepLineupsAtKickOff(matchId, kickOff);
      await new Promise((resolve) => setTimeout(resolve, 300));
      return { result };
    });
    expect(await keeping.result).toEqual({ keptTeamIds: [] });
  });

  it("keeps nothing when the Team saved a Lineup for another Format only", async () => {
    const team = await createTestTeam(await createTestPlayers(7));
    const matchId = await createTestMatch(team, await newTeam(), { startAt: kickOff, status: "SCHEDULED" });
    await saveTestLineup(team, before(60), { format: "SEVEN_A_SIDE" });

    await matchesService.keepLineupsAtKickOff(matchId, kickOff);
    expect(await kept(matchId, team)).toHaveLength(0);
  });

  it("drops Players who left the Team and leaves their positions empty", async () => {
    const { home, matchId } = await fixture();
    await saveTestLineup(home, before(60));
    await leaveTeam(home, home.playerIds[2]!);

    await matchesService.keepLineupsAtKickOff(matchId, kickOff);
    const [snapshot] = await kept(matchId, home);
    expect(snapshot!.players.map((p) => p.positionCode)).toEqual(["GK", "LB", "CM", "ST"]);
  });

  it("keeps the Lineup without a Captain who left before kick-off", async () => {
    const { home, matchId } = await fixture();
    await saveTestLineup(home, before(60));
    await leaveTeam(home, home.captainId);

    await matchesService.keepLineupsAtKickOff(matchId, kickOff);
    const [snapshot] = await kept(matchId, home);
    expect(snapshot!.submittedById).toBe(home.captainId);
    expect(snapshot!.players.map((p) => p.userId)).toEqual(home.playerIds.slice(1));
  });

  it("keeps nothing when nobody in the saved Lineup is still in the Team", async () => {
    const { home, matchId } = await fixture();
    await saveTestLineup(home, before(60));
    for (const userId of home.playerIds) await leaveTeam(home, userId);

    await matchesService.keepLineupsAtKickOff(matchId, kickOff);
    expect(await kept(matchId, home)).toHaveLength(0);
  });

  it.each<[MatchStatus, number]>([
    ["CANCELLED", 0],
    ["NO_SHOW", 0],
    // Verification already settled which Lineups count, so a late job adds nothing.
    ["VERIFIED", 0],
    ["AWAITING_RESULTS", 1],
    ["DISPUTED", 1],
  ])("a match that is %s: %i kept", async (status, count) => {
    const { home, matchId } = await fixture(status);
    await saveTestLineup(home, before(60));

    await matchesService.keepLineupsAtKickOff(matchId, kickOff);
    expect(await kept(matchId, home)).toHaveLength(count);
  });

  it("keeps one Lineup per Team when it runs again, or several times at once", async () => {
    const { home, away, matchId } = await fixture();
    await saveTestLineup(home, before(60));
    await saveTestLineup(away, before(60));

    const run = () => matchesService.keepLineupsAtKickOff(matchId, kickOff);
    const results = await Promise.all([run(), run(), run()]);
    expect(results.flatMap((r) => r.keptTeamIds).sort()).toEqual([home.id, away.id].sort());

    expect(await run()).toEqual({ keptTeamIds: [] });
    expect(await kept(matchId, home)).toHaveLength(1);
    expect(await kept(matchId, away)).toHaveLength(1);
  });
});

describe("Replies and the Lineup at kick-off (Spec 22, #322)", () => {
  it("drops a Player who is Out from the saved Lineup: no Appearance, and not rated", async () => {
    const { home, away, matchId } = await fixture();
    await saveTestLineup(home, before(60));
    await saveTestLineup(away, before(60));
    const [, out, answeredIn, ...noReply] = home.playerIds as [string, string, string, string, string];
    await reply(matchId, home, [out], "OUT");
    await reply(matchId, home, [answeredIn], "IN");

    await matchesService.keepLineupsAtKickOff(matchId, kickOff);
    const [snapshot] = await kept(matchId, home);
    expect(snapshot!.players.map((p) => p.positionCode)).toEqual(["GK", "RB", "CM", "ST"]);

    await verifyTestMatch(matchId, [2, 1]);
    const appearances = await matchesService.getVerifiedAppearancesBatch(home.playerIds);
    expect(appearances.has(out)).toBe(false);
    const rated = await prisma.playerRatingHistory.findMany({ where: { matchId, teamId: home.id } });
    expect(rated.map((r) => r.userId).sort()).toEqual([home.captainId, answeredIn, ...noReply].sort());
  });

  it("keeps and rates a Player who is Out in a Lineup the Captain set", async () => {
    const { home, matchId } = await fixture();
    await submitTestLineup(matchId, home);
    const out = home.playerIds[1]!;
    await reply(matchId, home, [out], "OUT");

    await matchesService.keepLineupsAtKickOff(matchId, kickOff);
    await verifyTestMatch(matchId, [2, 1]);
    expect((await matchesService.getVerifiedAppearancesBatch([out])).get(out)).toBe(1);
    expect(await prisma.playerRatingHistory.count({ where: { matchId, userId: out } })).toBe(1);
  });

  it("keeps nothing when everyone in the saved Lineup is Out", async () => {
    const { home, matchId } = await fixture();
    await saveTestLineup(home, before(60));
    await reply(matchId, home, home.playerIds, "OUT");

    expect(await matchesService.keepLineupsAtKickOff(matchId, kickOff)).toEqual({ keptTeamIds: [] });
  });

  it("ignores a Player's Out for another match, or for the other Team", async () => {
    const { home, away, matchId } = await fixture();
    const other = await createTestMatch(home, away, { startAt: kickOff, status: "SCHEDULED" });
    await saveTestLineup(home, before(60));
    await reply(other, home, [home.playerIds[1]!], "OUT");
    await reply(matchId, away, [home.playerIds[2]!], "OUT");

    await matchesService.keepLineupsAtKickOff(matchId, kickOff);
    const [snapshot] = await kept(matchId, home);
    expect(snapshot!.players.map((p) => p.userId)).toEqual(home.playerIds);
  });
});

describe("a Captain submitting at the moment of kick-off", () => {
  it("is told the Lineup is settled when the saved one was kept first", async () => {
    const { home, matchId } = await fixture();
    await saveTestLineup(home, before(60));
    const { formationCode, positions } = SUPPORTED_FORMATIONS.FIVE_A_SIDE;
    const slots = home.playerIds.map((userId, i) => ({ userId, positionCode: positions[i]!, sortOrder: i }));

    // The submission arrives while the job still holds the match.
    let submitting: Promise<unknown> | undefined;
    await prisma.$transaction(async (tx) => {
      await matchesService.keepLineupsAtKickOff(matchId, kickOff, tx);
      submitting = matchesService
        .submitMatchLineup(home.captainId, matchId, home.id, { formationCode, slots }, undefined, before(1))
        .catch((error: unknown) => error);
      await new Promise((resolve) => setTimeout(resolve, 300));
    });

    expect(await submitting).toMatchObject({ status: 409, code: "CONFLICT" });
    expect((await kept(matchId, home)).map((s) => s.source)).toEqual(["SAVED_LINEUP"]);
  });

  it("is refused past kick-off too when nothing was kept, with everyone Out", async () => {
    const startAt = new Date(Date.now() + 1_500);
    const [home, away] = await Promise.all([newTeam(), newTeam()]);
    const matchId = await createTestMatch(home, away, { startAt, status: "SCHEDULED" });
    await saveTestLineup(home, new Date(startAt.getTime() - 60_000));
    await reply(matchId, home, home.playerIds, "OUT");
    const { formationCode, positions } = SUPPORTED_FORMATIONS.FIVE_A_SIDE;
    const slots = home.playerIds.map((userId, i) => ({ userId, positionCode: positions[i]!, sortOrder: i }));

    let submitting: Promise<unknown> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM matches WHERE id = ${matchId} FOR UPDATE`;
      submitting = matchesService
        .submitMatchLineup(home.captainId, matchId, home.id, { formationCode, slots })
        .catch((error: unknown) => error);
      await new Promise((resolve) => setTimeout(resolve, startAt.getTime() - Date.now() + 100));
      await matchesService.keepLineupsAtKickOff(matchId, new Date(), tx);
    });

    expect(await submitting).toMatchObject({ status: 409, code: "CONFLICT" });
    expect(await kept(matchId, home)).toHaveLength(0);
  });
});

describe("the lineup-lock job", () => {
  it("is queued for kick-off when a match is scheduled", async () => {
    const enqueue = vi.spyOn(queue, "tryEnqueueLifecycleJob").mockResolvedValue(null);
    const { home, away, matchId } = await fixture();
    const { bookingId, pitchOwnerId, endAt } = await prisma.match.findUniqueOrThrow({ where: { id: matchId } });
    await prisma.match.delete({ where: { id: matchId } });

    const match = await matchesService.scheduleFromConfirmedBooking({
      bookingId,
      homeTeamId: home.id,
      awayTeamId: away.id,
      pitchOwnerId,
      startAt: kickOff,
      endAt,
      format: "FIVE_A_SIDE",
    });
    expect(enqueue).toHaveBeenCalledWith("lineup-lock", match.id, kickOff);
  });

  it("is queued again at startup for matches scheduled or awaiting results", async () => {
    const scheduled = await fixture("SCHEDULED");
    const awaiting = await fixture("AWAITING_RESULTS");
    const cancelled = await fixture("CANCELLED");
    const add = vi.fn(async (_name: string, _data: unknown, options: { jobId: string }) => ({ id: options.jobId }));

    const { deadlines } = await reconcileLifecycleDeadlines(kickOff, { add } as unknown as Queue<queue.LifecycleJobData>);

    const locks = deadlines.filter((d) => d.jobName === "lineup-lock");
    for (const { matchId } of [scheduled, awaiting]) {
      expect(locks).toContainEqual({
        jobName: "lineup-lock",
        resourceId: matchId,
        deadlineIso: kickOff.toISOString(),
      });
    }
    expect(locks.some((d) => d.resourceId === cancelled.matchId)).toBe(false);
  });
});
