import { randomUUID } from "node:crypto";
import request from "supertest";
import { expect, vi } from "vitest";
import type { Tournament, TournamentMatch, TournamentPlaces } from "@footconnect/shared";
import { createApp } from "../app";
import type { LifecycleJobName } from "../lib/queue";
import { prisma } from "../lib/prisma";
import { processOutbox } from "../modules/notifications/notifications.service";
import { handleLifecycleJob } from "../workers/lifecycle.worker";
import { authHeader, createTestUserWithRoles } from "./integration-helpers";
import { createTestTeam, type TestTeam } from "./match-world";
import { closeTestEntries, createTestTournament, enterTestTeams, FIRST_DAY } from "./tournament-world";

/** Playing a tournament over the API, once its Teams are entered. */

const app = createApp();
const BASE = "/api/v1/tournaments";
export const HOUR_MS = 3_600_000;

export interface Account {
  id: string;
  token: string;
}
export interface Captain {
  token: string;
  team: TestTeam;
}

export async function createAccount(role: "PITCH_OWNER" | "ADMIN" | "PLAYER"): Promise<Account> {
  const { user, accessToken } = await createTestUserWithRoles(app, [role]);
  return { id: user.id, token: accessToken };
}

/** Captains who are each alone in a Team. */
export function createCaptains(count: number): Promise<Captain[]> {
  return Promise.all(
    Array.from({ length: count }, async () => {
      const { id, token } = await createAccount("PLAYER");
      return { token, team: await createTestTeam([id]) };
    }),
  );
}

export function send(method: "get" | "post" | "put" | "patch", path: string, token: string, body?: object, key?: string) {
  const call = request(app)[method](path).set(authHeader(token));
  if (key) void call.set("Idempotency-Key", key);
  return body ? call.send(body) : call;
}

/** Sends a command with a key of its own, and returns the tournament or Entry it answers with. */
export async function command<T = Tournament>(path: string, token: string, body: object = {}): Promise<T> {
  const res = await send("post", `${BASE}/${path}`, token, body, randomUUID());
  if (res.status !== 200) throw new Error(`${path} answered ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body;
}

/** The status and message of a command that should be refused. */
export async function refusal(path: string, token: string, body: object = {}): Promise<[number, string]> {
  const res = await send("post", `${BASE}/${path}`, token, body, randomUUID());
  return [res.status, res.body.message];
}

export const readTournament = async (id: string, token: string): Promise<Tournament> =>
  (await send("get", `${BASE}/${id}`, token)).body;

export const matchOf = (tournament: Tournament, number: number): TournamentMatch =>
  tournament.matches.find((match) => match.number === number)!;

/** The matches of a Team, in order. */
export const matchesOf = (tournament: Tournament, teamId: string): TournamentMatch[] =>
  tournament.matches.filter((match) => [match.homeTeam?.id, match.awayTeam?.id].includes(teamId));

/** Who has a place of the draw: "A1" from the first match of its group. */
export const teamAt = (tournament: Tournament, place: string) => {
  const match = tournament.matches.find((m) => m.stage === "GROUP" && (m.home === place || m.away === place))!;
  return match.home === place ? match.homeTeam! : match.awayTeam!;
};

export const teamsOf = (tournament: Tournament, number: number) => {
  const { homeTeam, awayTeam } = matchOf(tournament, number);
  return [homeTeam, awayTeam];
};

/** A tournament on a Pitch of its own, after the draw. */
export async function drawTestTournament(
  owner: Account,
  entered: Captain[],
  { firstDay = FIRST_DAY, places = 8 as TournamentPlaces } = {},
): Promise<Tournament> {
  const { id } = await createTestTournament(owner.id, { firstDay, places });
  await enterTestTeams(id, entered.map((captain) => captain.team));
  await closeTestEntries(id);
  return command(`${id}/draw`, owner.token);
}

/** As if the match had been booked and then played, each at an hour of its own on the Pitch. */
export async function finishMatch(
  { id, number }: TournamentMatch,
  startAt = new Date(Date.now() - (40 - 2 * number) * HOUR_MS),
): Promise<void> {
  const data = { startAt, endAt: new Date(startAt.getTime() + HOUR_MS) };
  await prisma.tournamentMatch.update({ where: { id }, data });
  const bookedAt = new Date(startAt.getTime() - 48 * HOUR_MS);
  await prisma.booking.updateMany({ where: { tournamentMatchId: id }, data: { ...data, confirmedAt: bookedAt } });
  await prisma.match.updateMany({ where: { booking: { tournamentMatchId: id } }, data: { ...data, createdAt: bookedAt } });
}

/**
 * Every group match, the lower place always winning 1-0: A1 and B1 are first, A2 and B2 second.
 * With `earlierMs`, each was that long before its own time, so they keep their days.
 */
export async function playGroups(tournament: Tournament, owner: Account, earlierMs?: number): Promise<Tournament> {
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const playedAt = ({ startAt }: TournamentMatch) =>
    earlierMs === undefined ? undefined : new Date(new Date(startAt).getTime() - earlierMs);
  const matches = numbers.map((number) => matchOf(tournament, number));
  await Promise.all(matches.map((match) => finishMatch(match, playedAt(match))));
  const score = (number: number) =>
    command(`${tournament.id}/matches/${matchOf(tournament, number).id}/score`, owner.token, { homeScore: 1, awayScore: 0 });
  for (const number of numbers.slice(0, 10)) await score(number);
  // The last of each group, sent together.
  await Promise.all([11, 12].map(score));
  return readTournament(tournament.id, owner.token);
}

/** Sends every message waiting, also those other test files left behind. */
export async function tellEveryone(): Promise<void> {
  while ((await processOutbox(200)).processedCount > 0);
}

/** Until another transaction waits for a lock, in the database of this test file. */
export async function untilSomethingWaits(): Promise<void> {
  await vi.waitFor(
    async () => {
      const waiting = await prisma.$queryRaw<unknown[]>`
        SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'
      `;
      expect(waiting).not.toHaveLength(0);
    },
    { timeout: 10_000 },
  );
}

/** Runs a lifecycle job as the worker does, at any time after its deadline. */
export async function runJob(jobName: LifecycleJobName, resourceId: string, deadline = new Date()): Promise<unknown> {
  const data = { jobName, resourceId, deadlineIso: deadline.toISOString() };
  return handleLifecycleJob({ data } as Parameters<typeof handleLifecycleJob>[0]);
}
