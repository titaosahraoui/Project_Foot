import { randomUUID } from "node:crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TournamentEntry, TournamentPlaces } from "@footconnect/shared";
import { createApp } from "../../../app";
import { addDays, dayOf, startOfDay } from "../../../lib/algiers-day";
import { prisma } from "../../../lib/prisma";
import {
  authHeader,
  createTestUserWithRoles,
  disconnectTestDependencies,
} from "../../../test/integration-helpers";
import {
  clearMatchWorld,
  createTestMatch,
  createTestPlayers,
  createTestTeam,
  type TestTeam,
} from "../../../test/match-world";
import { drawGroups } from "../draw";
import { proposeSchedule } from "../schedule";

const app = createApp();
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const BASE = "/api/v1/tournaments";
const TODAY = dayOf(new Date());
/** An hour in Algiers, `days` after today. */
const algiersTime = (days: number, hour: number) =>
  new Date(startOfDay(addDays(TODAY, days)).getTime() + hour * HOUR_MS);
/** The first evening, in days after today. A tournament with 8 places takes five. */
const FIRST = 5;

interface Captain {
  token: string;
  team: TestTeam;
}

describe("Entries and the draw (#364)", { timeout: 60_000 }, () => {
  let ownerId: string;
  let owner: string;
  let otherOwner: string;
  let admin: string;

  beforeAll(async () => {
    const accounts = await Promise.all(
      (["PITCH_OWNER", "PITCH_OWNER", "ADMIN"] as const).map((role) => createTestUserWithRoles(app, [role])),
    );
    ownerId = accounts[0]!.user.id;
    [owner, otherOwner, admin] = accounts.map((a) => a.accessToken) as [string, string, string];
  });

  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId } });
    await prisma.tournament.deleteMany({ where: { hostId: ownerId } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const post = (path: string, token = owner, body: object = {}, key: string = randomUUID()) =>
    request(app).post(`${BASE}/${path}`).set(authHeader(token)).set("Idempotency-Key", key).send(body);
  const patch = (path: string, body: object, token = owner) =>
    request(app).patch(`${BASE}/${path}`).set(authHeader(token)).send(body);
  const get = (path: string, token = owner) => request(app).get(`${BASE}/${path}`).set(authHeader(token));

  async function createCaptain(): Promise<Captain> {
    const { user, accessToken } = await createTestUserWithRoles(app, ["PLAYER"]);
    return { token: accessToken, team: await createTestTeam([user.id]) };
  }
  const createTeams = async (count: number) =>
    Promise.all((await createTestPlayers(count)).map((playerId) => createTestTeam([playerId])));

  /** Published on a Pitch of its own, open every day from 08:00 to 23:00, from 18:00 to 22:00. */
  async function createTournament({ places = 8 as TournamentPlaces, firstDay = FIRST, name = "Hydra Cup" } = {}) {
    const pitch = await prisma.pitch.create({
      data: {
        ownerId,
        name: `Hydra ${randomUUID().slice(0, 8)}`,
        address: "Hydra",
        city: "Algiers",
        lat: 36.75,
        lng: 3.05,
        surface: "ARTIFICIAL_TURF",
        availabilityRules: {
          create: Array.from({ length: 7 }, (_, dayOfWeek) => ({ dayOfWeek, startMinute: 480, endMinute: 1380 })),
        },
        gameOptions: { create: { format: "FIVE_A_SIDE", durationMinutes: 60, priceAmountMinor: 400_000 } },
      },
      include: { gameOptions: true },
    });
    const matches = proposeSchedule({
      places,
      durationMinutes: 60,
      pitches: [{ id: pitch.id, bufferMinutes: 0 }],
      days: Array.from({ length: places === 8 ? 5 : 12 }, (_, i) => addDays(TODAY, firstDay + i)),
      startMinute: 18 * 60,
      endMinute: 22 * 60,
      notBefore: new Date(),
      isFree: () => true,
    });
    const { id } = await prisma.tournament.create({
      data: {
        hostId: ownerId,
        pitchOwnerId: ownerId,
        city: "ALGIERS",
        name,
        format: "FIVE_A_SIDE",
        durationMinutes: 60,
        places,
        entryFeeAmountMinor: 500_000,
        prize: "50 000 DZD",
        closesAt: algiersTime(firstDay - 3, 12),
        matches: { createMany: { data: matches } },
      },
    });
    return { id, pitchId: pitch.id, gameOptionId: pitch.gameOptions[0]!.id, matches };
  }

  /** Entries straight in the database, in the order of the Teams. */
  async function enter(tournamentId: string, teams: TestTeam[], state: "ASKED" | "ACCEPTED" = "ACCEPTED") {
    const entries = await prisma.tournamentEntry.createManyAndReturn({
      data: teams.map((team) => ({
        tournamentId,
        teamId: team.id,
        state,
        askedAt: new Date(),
        acceptedAt: state === "ACCEPTED" ? new Date() : null,
      })),
    });
    return teams.map((team) => entries.find((entry) => entry.teamId === team.id)!.id);
  }
  const closeEntries = (id: string) =>
    prisma.tournament.update({ where: { id }, data: { closesAt: new Date(Date.now() - 1000) } });
  const entriesOf = async (id: string): Promise<TournamentEntry[]> => (await get(`${id}/entries`)).body;
  const groupsOf = async (id: string) =>
    (await entriesOf(id))
      .filter((entry) => entry.group)
      .map(({ team, group, place }) => `${group}${place} ${team.id}`)
      .sort();

  it("a Captain asks, the Host sees the Team and answers, and the Team can withdraw until the draw", async () => {
    const tournament = await createTournament();
    const playerIds = await createTestPlayers(5, { elo: 1200, ratedMatches: 6, division: 3 });
    const team = await createTestTeam(playerIds, { elo: 1100, matchesPlayed: 4, division: 3 });
    await prisma.teamReliability.create({
      data: { teamId: team.id, completed: 9, noShows: 1, resolvedCount: 10, earnedQuarterPoints: 36, percentage: 90 },
    });
    const captain = await createCaptain();
    const [entryId] = await enter(tournament.id, [team], "ASKED");
    const asked = await post(`${tournament.id}/entries`, captain.token, { teamId: captain.team.id });
    expect(asked.status, JSON.stringify(asked.body)).toBe(201);
    expect(asked.body).toMatchObject({ state: "ASKED", paymentStatus: "UNPAID", group: null, place: null });

    const [first, second] = await entriesOf(tournament.id);
    expect(first).toMatchObject({
      id: entryId,
      team: { id: team.id, division: 3, strength: 1200, reliability: { percentage: 90, label: "RELIABLE" } },
    });
    expect(second).toMatchObject({
      id: asked.body.id,
      team: { id: captain.team.id, division: null, strength: 1000, reliability: { label: "NEW" } },
    });

    const entry = `${tournament.id}/entries/${asked.body.id}`;
    expect((await post(`${entry}/accept`)).body.state).toBe("ACCEPTED");
    expect((await post(`${entry}/decline`)).status).toBe(409);
    expect((await post(`${tournament.id}/entries/${entryId}/decline`)).body.state).toBe("DECLINED");
    expect((await post(`${tournament.id}/entries/${entryId}/accept`)).status).toBe(409);

    expect((await post(`${entry}/withdraw`, captain.token)).body.state).toBe("WITHDRAWN");
    expect((await post(`${entry}/accept`)).status).toBe(409);
    const again = await post(`${tournament.id}/entries`, captain.token, { teamId: captain.team.id });
    expect(again.body).toMatchObject({ id: asked.body.id, state: "ASKED" });
    // Declined for good.
    await post(`${entry}/decline`);
    expect((await post(`${tournament.id}/entries`, captain.token, { teamId: captain.team.id })).status).toBe(409);
  });

  it("refuses a Team that can't enter, and anything once entries close", async () => {
    const tournament = await createTournament();
    const captain = await createCaptain();
    const ask = (token = captain.token) => post(`${tournament.id}/entries`, token, { teamId: captain.team.id });

    expect((await ask((await createCaptain()).token)).status).toBe(403);
    await prisma.team.update({ where: { id: captain.team.id }, data: { city: "ORAN" } });
    expect((await ask()).body).toMatchObject({ code: "CONDITIONS_VIOLATION" });
    await prisma.team.update({ where: { id: captain.team.id }, data: { city: "ALGIERS" } });

    const [waiting] = await enter(tournament.id, await createTeams(1), "ASKED");
    await closeEntries(tournament.id);
    expect((await ask()).body.message).toBe("Entries are closed");
    expect((await post(`${tournament.id}/entries/${waiting}/accept`)).body.message).toBe("Entries are closed");
    // The Host can open them again.
    expect((await patch(tournament.id, { closesAt: algiersTime(FIRST - 2, 18) })).status).toBe(200);
    expect((await ask()).status).toBe(201);

    await post(`${tournament.id}/cancel`, owner, { reason: "The floodlights are out" });
    expect((await post(`${tournament.id}/entries/${waiting}/accept`)).body.message).toBe("This tournament is cancelled");
  });

  it("tells a Captain which matches the Team already has on the tournament's days", async () => {
    const tournament = await createTournament();
    const captain = await createCaptain();
    const [opponent] = await createTeams(1);
    const at = (days: number, hour: number, home = captain.team, away = opponent!) =>
      createTestMatch(home, away, { startAt: algiersTime(days, hour), status: "SCHEDULED" });
    // After midnight, the first counts with the evening before the tournament.
    await at(FIRST, 2);
    const sameDay = await at(FIRST, 10);
    const lastNight = await at(FIRST + 5, 1, opponent!, captain.team);
    await at(FIRST + 5, 20);

    const check = `${tournament.id}/entries/check?teamId=${captain.team.id}`;
    const res = await get(check, captain.token);
    expect(res.status, JSON.stringify(res.body)).toBe(200);
    const { name: opponentName } = await prisma.team.findUniqueOrThrow({ where: { id: opponent!.id } });
    expect(res.body.matches).toEqual([
      {
        id: sameDay,
        startAt: algiersTime(FIRST, 10).toISOString(),
        endAt: algiersTime(FIRST, 11).toISOString(),
        opponentName,
      },
      expect.objectContaining({ id: lastNight, opponentName }),
    ]);
    expect((await get(check, (await createCaptain()).token)).status).toBe(403);
  });

  it("locks the Entry Fee, prize and Format once a Team is accepted, or has paid", async () => {
    const tournament = await createTournament();
    const teams = await createTeams(1);
    const [entryId] = await enter(tournament.id, teams, "ASKED");
    const terms = { entryFeeAmountMinor: 600_000, prize: "A trophy", format: "SEVEN_A_SIDE" };
    expect((await patch(tournament.id, terms)).body).toMatchObject(terms);

    const expectLocked = async () => {
      for (const change of [{ entryFeeAmountMinor: 0 }, { prize: "Nothing" }, { format: "FIVE_A_SIDE" }]) {
        const refused = await patch(tournament.id, change);
        expect(refused.status).toBe(409);
      }
      expect((await get(tournament.id)).body).toMatchObject(terms);
    };
    const pay = (paymentStatus: string) =>
      patch(`${tournament.id}/entries/${entryId}/payment`, { paymentStatus });
    expect((await pay("PAID_AT_VENUE")).body.paymentStatus).toBe("PAID_AT_VENUE");
    await expectLocked();
    expect((await pay("UNPAID")).body.paymentStatus).toBe("UNPAID");
    expect((await patch(tournament.id, { prize: "A trophy" })).status).toBe(200);

    await post(`${tournament.id}/entries/${entryId}/accept`);
    await expectLocked();
    // Also when that Team has withdrawn since.
    await prisma.tournamentEntry.update({ where: { id: entryId! }, data: { state: "WITHDRAWN" } });
    await expectLocked();
    for (const fixed of [{ places: 16 }, { durationMinutes: 90 }]) {
      expect((await patch(tournament.id, fixed)).status).toBe(400);
    }

    const closesAt = algiersTime(FIRST - 2, 18).toISOString();
    const changed = { ...terms, name: "Hydra Ramadan Cup", note: "Bring bibs", closesAt };
    expect((await patch(tournament.id, changed)).body).toMatchObject(changed);
    expect((await patch(tournament.id, { note: null })).body.note).toBeNull();
    const tooLate = await patch(tournament.id, { closesAt: algiersTime(FIRST - 2, 19).toISOString() });
    expect(tooLate.body.message).toContain("at least 48 hours");
  });

  it("two requests for the last place never both succeed", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, async () => {
        const tournament = await createTournament();
        const teams = await createTeams(9);
        await enter(tournament.id, teams.slice(0, 7));
        const waiting = await enter(tournament.id, teams.slice(7), "ASKED");
        const answers = await Promise.all(waiting.map((id) => post(`${tournament.id}/entries/${id}/accept`)));
        const accepted = (await entriesOf(tournament.id)).filter((entry) => entry.state === "ACCEPTED");
        return [accepted.length, ...answers.map((res) => res.status).sort()];
      }),
    );
    for (const result of results) expect(result).toEqual([8, 200, 409]);
  });

  it("a Team is never in two tournaments with dates in common", async () => {
    const [cup, sameWeek, nextDay] = await Promise.all([
      createTournament({ name: "Hydra Cup" }),
      // Its first day is the last day of the other.
      createTournament({ firstDay: FIRST + 4 }),
      createTournament({ firstDay: FIRST + 5 }),
    ]);
    const captain = await createCaptain();
    const teamId = captain.team.id;
    const ask = async (id: string) => post(`${id}/entries`, captain.token, { teamId });
    const waiting = await ask(sameWeek.id);
    const { body: entry } = await ask(cup.id);
    expect((await post(`${cup.id}/entries/${entry.id}/accept`)).status).toBe(200);

    const refused = await post(`${sameWeek.id}/entries/${waiting.body.id}/accept`);
    expect(refused.status).toBe(409);
    expect(refused.body.message).toBe("This Team is already in Hydra Cup, which has dates in common");
    expect((await ask(nextDay.id)).status).toBe(201);
    await post(`${sameWeek.id}/entries/${waiting.body.id}/withdraw`, captain.token);
    expect((await ask(sameWeek.id)).status).toBe(409);
    await post(`${cup.id}/cancel`, owner, { reason: "The floodlights are out" });
    expect((await ask(sameWeek.id)).status).toBe(201);

    // Accepted by two at the same moment.
    const results = await Promise.all(
      Array.from({ length: 10 }, async () => {
        const pair = await Promise.all([createTournament(), createTournament()]);
        const teams = await createTeams(1);
        const paths = await Promise.all(
          pair.map(async ({ id }) => `${id}/entries/${(await enter(id, teams, "ASKED"))[0]}/accept`),
        );
        return Promise.all(paths.map((path) => post(path)));
      }),
    );
    for (const pair of results) expect(pair.map((res) => res.status).sort()).toEqual([200, 409]);
  });

  it("draws a short tournament once, and gives back the times of the empty place", async () => {
    const tournament = await createTournament();
    const teams = await createTeams(8);
    const strongest = teams.slice(0, 2);
    await prisma.playerRating.createMany({
      data: strongest.map((team) => ({ userId: team.captainId, rating: 1800, matchesPlayed: 9 })),
    });
    // Seven play: the eighth archives its Team after being accepted. A ninth never got an answer.
    const entryIds = await enter(tournament.id, teams);
    const [waiting] = await enter(tournament.id, await createTeams(1), "ASKED");
    await prisma.team.update({ where: { id: teams[7]!.id }, data: { status: "ARCHIVED" } });
    expect((await post(`${tournament.id}/draw`)).body.message).toBe("The draw takes place after entries close");
    await closeEntries(tournament.id);

    const draws = await Promise.all(Array.from({ length: 5 }, () => post(`${tournament.id}/draw`)));
    expect(draws.map((res) => res.status)).toEqual([200, 200, 200, 200, 200]);
    const { body: drawn } = draws[0]!;
    for (const { body } of draws) expect(body).toEqual(drawn);
    expect(drawn.status).toBe("DRAWN");
    const groups = await groupsOf(tournament.id);
    expect(groups).toHaveLength(7);
    expect((await post(`${tournament.id}/draw`)).body).toEqual(drawn);
    expect(await groupsOf(tournament.id)).toEqual(groups);

    const entries = await entriesOf(tournament.id);
    const entryOf = (id: string) => entries.find((entry) => entry.id === id)!;
    expect(strongest.map((_, i) => entryOf(entryIds[i]!).group).sort()).toEqual(["A", "B"]);
    expect(entryOf(entryIds[7]!)).toMatchObject({ state: "WITHDRAWN", group: null });
    expect(entryOf(waiting!).state).toBe("DECLINED");

    // Anyone can check it from what is stored.
    const stored = await prisma.tournament.findUniqueOrThrow({
      where: { id: tournament.id },
      include: { entries: { where: { group: { not: null } } } },
    });
    const replayed = drawGroups(
      8,
      stored.entries.map((entry) => ({ id: entry.teamId, strength: entry.drawStrength! })),
      stored.drawSeed!,
    );
    expect(replayed.map(({ teamId, group, place }) => `${group}${place} ${teamId}`).sort()).toEqual(groups);

    // The fourth place of one group is empty, and so are its three matches.
    const short = groups.some((place) => place.startsWith("A4")) ? "B4" : "A4";
    const dropped = tournament.matches.filter((match) => [match.home, match.away].includes(short));
    expect(dropped).toHaveLength(3);
    const left = tournament.matches.filter((match) => !dropped.includes(match));
    expect(drawn.matches.map((match: { number: number }) => match.number)).toEqual(left.map((match) => match.number));
    const slots = await request(app)
      .get(`/api/v1/pitches/${tournament.pitchId}/available-slots`)
      .query({
        from: algiersTime(FIRST, 0).toISOString(),
        to: new Date(algiersTime(FIRST, 0).getTime() + DAY_MS).toISOString(),
        gameOptionId: tournament.gameOptionId,
      });
    const starts = slots.body.map((slot: { startAt: string }) => slot.startAt);
    const firstEvening = tournament.matches.filter((match) => match.startAt < algiersTime(FIRST + 1, 0));
    expect(firstEvening).toHaveLength(4);
    for (const match of firstEvening) {
      expect(starts.includes(match.startAt.toISOString())).toBe(dropped.includes(match));
    }

    // Nobody changes the draw afterwards.
    const after = await Promise.all([
      patch(tournament.id, { closesAt: algiersTime(FIRST - 2, 18) }),
      post(`${tournament.id}/entries/${waiting}/accept`),
    ]);
    expect(after.map((res) => res.status)).toEqual([409, 409]);
    const cancelled = await post(`${tournament.id}/cancel`, owner, { reason: "The floodlights are out" });
    expect(cancelled.body.status).toBe("CANCELLED");
    expect(await prisma.tournamentMatch.count({ where: { tournamentId: tournament.id, holdsTime: true } })).toBe(0);
  });

  it("draws 16 places with 12 Teams or more, and never with fewer", async () => {
    const tournament = await createTournament({ places: 16 });
    const teams = await createTeams(12);
    await enter(tournament.id, teams.slice(0, 11));
    await closeEntries(tournament.id);
    const refused = await post(`${tournament.id}/draw`);
    expect(refused.status).toBe(422);
    expect(refused.body.message).toBe("The draw needs at least 12 Teams, and there are 11");

    await enter(tournament.id, teams.slice(11));
    const drawn = await post(`${tournament.id}/draw`);
    // Four groups of 3 play 12 matches, then the 7 of the knockout.
    expect(drawn.body.matches).toHaveLength(19);
    const places = (await groupsOf(tournament.id)).map((place) => place.slice(0, 2));
    expect(places).toEqual(["A", "B", "C", "D"].flatMap((group) => [1, 2, 3].map((place) => `${group}${place}`)));
  });

  it("a repeated request does nothing the second time, even after something else happened", async () => {
    const tournament = await createTournament();
    const captain = await createCaptain();
    const body = { teamId: captain.team.id };
    const [askKey, withdrawKey] = [randomUUID(), randomUUID()];
    const { body: entry } = await post(`${tournament.id}/entries`, captain.token, body, askKey);
    const path = `${tournament.id}/entries/${entry.id}`;
    await post(`${path}/withdraw`, captain.token, {}, withdrawKey);
    expect((await post(`${tournament.id}/entries`, captain.token, body, askKey)).body.state).toBe("WITHDRAWN");
    await post(`${tournament.id}/entries`, captain.token, body);
    expect((await post(`${path}/withdraw`, captain.token, {}, withdrawKey)).body.state).toBe("ASKED");
    expect(await prisma.tournamentEntry.count({ where: { tournamentId: tournament.id } })).toBe(1);

    // Once someone else is Captain, a repeat shows nothing.
    await prisma.teamMembership.updateMany({ where: { teamId: captain.team.id }, data: { role: "MEMBER" } });
    const repeated = await Promise.all([
      post(`${tournament.id}/entries`, captain.token, body, askKey),
      post(`${path}/withdraw`, captain.token, {}, withdrawKey),
    ]);
    expect(repeated.map((res) => res.status)).toEqual([403, 403]);
  });

  it("only the Host answers, marks fees and draws, and only the Team's Captain withdraws", async () => {
    const [tournament, another] = await Promise.all([createTournament(), createTournament()]);
    const captain = await createCaptain();
    const [entryId] = await enter(tournament.id, [captain.team], "ASKED");
    const entry = `${tournament.id}/entries/${entryId}`;
    for (const token of [otherOwner, captain.token, admin]) {
      const refused = await Promise.all([
        get(`${tournament.id}/entries`, token),
        patch(tournament.id, { name: "Mine now" }, token),
        post(`${entry}/accept`, token),
        post(`${entry}/decline`, token),
        patch(`${entry}/payment`, { paymentStatus: "WAIVED" }, token),
        post(`${tournament.id}/draw`, token),
      ]);
      expect(refused.map((res) => res.status)).toEqual([403, 403, 403, 403, 403, 403]);
    }
    for (const token of [owner, admin, (await createCaptain()).token]) {
      expect((await post(`${entry}/withdraw`, token)).status).toBe(403);
    }
    // Under another tournament, it isn't found.
    expect((await post(`${another.id}/entries/${entryId}/accept`)).status).toBe(404);
    expect((await entriesOf(tournament.id))[0]).toMatchObject({ state: "ASKED", paymentStatus: "UNPAID" });
  });
});
