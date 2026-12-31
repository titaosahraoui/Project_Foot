import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  hostedTournamentSchema,
  insightsSchema,
  isEverUpTo,
  playerTournamentSchema,
  tournamentActions,
  tournamentSchema,
  type Tournament,
  type TournamentAction,
  type TournamentState,
} from "@footconnect/shared";
import { prisma } from "../../lib/prisma";
import { disconnectTestDependencies } from "../../test/integration-helpers";
import { clearMatchWorld } from "../../test/match-world";
import {
  command,
  createAccount,
  createCaptains,
  drawTestTournament,
  finishMatch,
  matchOf,
  send,
  type Account,
  type Captain,
} from "../../test/tournament-play";
import {
  algiersDay,
  answer,
  createHost,
  createOffer,
  createProposal,
  createTestPitch,
  offerFor,
  type Host,
} from "../../test/tournament-proposals";
import { algiersTime, closeTestEntries, createTestTournament, enterTestTeams, FIRST_DAY } from "../../test/tournament-world";

const BASE = "/api/v1/tournaments";
const PRICE = 6_000_000;

describe("Who does what in a Player's tournament (#380)", { timeout: 60_000 }, () => {
  let owner: Account;
  let host: Host;
  let admin: Account;
  /** Eight Captains with a Team in every tournament here, and one whose Team waits for an answer. */
  let captains: Captain[];
  let waiting: Captain;

  beforeAll(async () => {
    [owner, host, admin] = await Promise.all([createAccount("PITCH_OWNER"), createHost(), createAccount("ADMIN")]);
    [waiting, ...captains] = (await createCaptains(9)) as [Captain, ...Captain[]];
  });
  afterAll(async () => {
    await prisma.pitch.deleteMany({ where: { ownerId: owner.id } });
    await prisma.tournament.deleteMany({ where: { pitchOwnerId: owner.id } });
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  /** A Player hosts one at a time, and a Team can't be in two with a day in common. */
  async function endOthers(): Promise<void> {
    const of = { hostId: host.id };
    await prisma.tournament.updateMany({ where: { ...of, status: { in: ["PROPOSED", "OFFERED"] } }, data: { status: "REFUSED" } });
    await prisma.tournament.updateMany({ where: { ...of, status: { in: ["OPEN", "DRAWN"] } }, data: { status: "CANCELLED" } });
  }
  const giveToHost = (id: string, change: object = {}) =>
    prisma.tournament.update({ where: { id }, data: { hostId: host.id, priceAmountMinor: PRICE, ...change } });

  async function openTournament(): Promise<string> {
    await endOthers();
    const { id } = await createTestTournament(owner.id);
    await giveToHost(id);
    await enterTestTeams(id, captains.map((captain) => captain.team));
    // One place is free, for the Team that asks.
    await prisma.tournamentEntry.deleteMany({ where: { tournamentId: id, teamId: captains[7]!.team.id } });
    await enterTestTeams(id, [waiting.team], "ASKED");
    return id;
  }
  /** Match 1 is over, without a score. */
  async function drawnTournament(): Promise<string> {
    await endOthers();
    const tournament = await drawTestTournament(owner, captains);
    await finishMatch(matchOf(tournament, 1));
    await giveToHost(tournament.id);
    return tournament.id;
  }
  const proposal = async () => {
    await endOthers();
    return createTestPitch(owner.id);
  };
  const ended = async (status: "DECLINED" | "REFUSED" | "EXPIRED") => {
    const { id } = await createProposal(host, await proposal());
    await prisma.tournament.update({ where: { id }, data: { status, respondBy: null } });
    return id;
  };

  const WORLDS: Record<TournamentState, () => Promise<string>> = {
    PROPOSED: async () => (await createProposal(host, await proposal())).id,
    OFFERED: async () => (await createOffer(host, owner, await proposal())).id,
    DECLINED: () => ended("DECLINED"),
    REFUSED: () => ended("REFUSED"),
    EXPIRED: () => ended("EXPIRED"),
    OPEN: openTournament,
    DRAWN: drawnTournament,
    CANCELLED: async () => {
      const id = await drawnTournament();
      await command(`${id}/cancel`, owner.token, { reason: "Rain" });
      return id;
    },
  };

  /** What each action sends, with everything in it right but maybe the person or the moment. */
  const SENT: Record<TournamentAction, (id: string, by: Account) => Promise<{ status: number; body: unknown }>> = {
    declineProposal: (id, by) => answer(id, by, "decline", { reason: "Closed that week" }),
    offer: async (id, by) => {
      const { proposedPitchId } = await read(id);
      return answer(id, by, "offer", offerFor([proposedPitchId ?? randomUUID()]));
    },
    withdrawOffer: (id, by) => answer(id, by, "withdraw-offer"),
    refuse: async (id, by) => answer(id, by, "refuse", { respondBy: await respondByOf(id) }),
    confirm: async (id, by) => {
      const terms = { entryFeeAmountMinor: 500_000, prize: "A trophy", closesAt: algiersTime(5, 20).toISOString() };
      return answer(id, by, "confirm", { ...terms, respondBy: await respondByOf(id) });
    },
    edit: (id, by) => send("patch", `${BASE}/${id}`, by.token, { name: `Cup ${randomUUID().slice(0, 8)}` }),
    answerTeams: async (id, by) => post(`${id}/entries/${await entryOf(id, waiting)}/accept`, by),
    markEntryFees: async (id, by) =>
      send("patch", `${BASE}/${id}/entries/${await entryOf(id, captains[0]!)}/payment`, by.token, {
        paymentStatus: "PAID_AT_VENUE",
      }),
    removeTeams: async (id, by) =>
      post(`${id}/entries/${await entryOf(id, captains[1]!)}/remove`, by, { reason: "No answer" }),
    draw: (id, by) => post(`${id}/draw`, by),
    cancel: (id, by) => post(`${id}/cancel`, by, { reason: "Rain" }),
    moveMatches: async (id, by) => {
      const { matches } = await read(id);
      const last = matches.at(-1);
      const input = { pitchId: last?.pitchId ?? randomUUID(), startAt: algiersTime(FIRST_DAY + 9, 19).toISOString(), reason: "Rain" };
      return post(`${id}/matches/${last?.id ?? randomUUID()}/move`, by, input);
    },
    enterScores: async (id, by) =>
      post(`${id}/matches/${(await read(id)).matches[0]?.id ?? randomUUID()}/score`, by, { homeScore: 2, awayScore: 1 }),
    markPrice: (id, by) => send("patch", `${BASE}/${id}/price/payment`, by.token, { paymentStatus: "PAID_AT_VENUE" }),
  };
  const post = (path: string, by: Account, body: object = {}) => send("post", `${BASE}/${path}`, by.token, body, randomUUID());
  const read = (id: string) =>
    prisma.tournament.findUniqueOrThrow({
      where: { id },
      include: { matches: { orderBy: { number: "asc" } }, entries: { orderBy: { id: "asc" } } },
    });
  const respondByOf = async (id: string) => (await read(id)).respondBy ?? new Date();
  const entryOf = async (id: string, { team }: Captain) =>
    (await read(id)).entries.find((entry) => entry.teamId === team.id)?.id ?? randomUUID();

  /** Each of these leaves the tournament in the same state, so one can follow the other. */
  const IN_PLACE: TournamentAction[] = ["edit", "answerTeams", "markEntryFees", "moveMatches", "enterScores", "markPrice", "removeTeams"];
  const ACTIONS = Object.keys(SENT) as TournamentAction[];

  it.each(Object.keys(WORLDS) as TournamentState[])("%s: everyone can do what is up to them, and nothing else", async (status) => {
    const id = await WORLDS[status]();
    const people = { hostId: host.id, pitchOwnerId: owner.id };
    const captain = { id: captains[0]!.team.captainId, token: captains[0]!.token };
    const everyone = Object.entries({ host, owner, captain, admin });
    const isAllowed = (userId: string, action: TournamentAction) => tournamentActions({ status, ...people }, userId).has(action);

    if (status === "OPEN") await closeTestEntries(id); // so that only the person can be wrong for the draw
    for (const [who, person] of everyone) {
      for (const action of ACTIONS.filter((action) => !isAllowed(person.id, action))) {
        const before = await read(id);
        const res = await SENT[action](id, person);
        const label = `${who}, ${action}: ${res.status} ${JSON.stringify(res.body)}`;
        expect(await read(id), label).toEqual(before);
        // Nobody else gets through. The one it is up to can repeat what they have done already.
        if (!isEverUpTo(people, person.id, action)) expect([403, 404], label).toContain(res.status);
        else expect([200, 404, 409], label).toContain(res.status);
      }
    }
    if (status === "OPEN") await prisma.tournament.update({ where: { id }, data: { closesAt: algiersTime(FIRST_DAY - 3, 12) } });

    const allowed = [...IN_PLACE, ...ACTIONS.filter((action) => !IN_PLACE.includes(action))].flatMap((action) =>
      everyone.filter(([, { id: userId }]) => isAllowed(userId, action)).map(([who, person]) => ({ action, who, person })),
    );
    for (const { action, who, person } of allowed) {
      const target = IN_PLACE.includes(action) ? id : await WORLDS[status]();
      if (action === "draw") await closeTestEntries(target);
      const res = await SENT[action](target, person);
      expect(res.status, `${who}, ${action}: ${JSON.stringify(res.body)}`).toBe(200);
    }
  });

  it("after the draw, a Host is told whose it is now", async () => {
    const id = await drawnTournament();
    const messageOf = async (action: TournamentAction, by: Account) => {
      const { status, body } = await SENT[action](id, by);
      return [status, (body as { message: string }).message];
    };
    expect(await messageOf("removeTeams", host)).toEqual([409, "After the draw, only the Pitch Owner can do this"]);
    expect(await messageOf("cancel", host)).toEqual([409, "After the draw, only the Pitch Owner can do this"]);
    expect(await messageOf("draw", owner)).toEqual([403, "Only its Host can do this"]);
  });

  it("the Format stays the one the Pitch Owner made an offer for", async () => {
    const id = await openTournament();
    await prisma.tournamentEntry.deleteMany({ where: { tournamentId: id } });
    const edit = (change: object) => send("patch", `${BASE}/${id}`, host.token, change);
    expect((await edit({ format: "SEVEN_A_SIDE" })).status).toBe(409);
    expect((await edit({ format: "FIVE_A_SIDE", entryFeeAmountMinor: 0, prize: "A cup" })).body).toMatchObject({
      entryFeeAmountMinor: 0,
      prize: "A cup",
    });
    // Also once the Pitch Owner has taken over from a Host who left.
    await prisma.tournament.update({ where: { id }, data: { hostId: owner.id } });
    expect((await send("patch", `${BASE}/${id}`, owner.token, { format: "SEVEN_A_SIDE" })).status).toBe(409);
  });

  it("the Bookings of its matches are the Pitch Owner's", async () => {
    const id = await openTournament();
    await closeTestEntries(id);
    await SENT.draw(id, host);
    const bookings = await prisma.booking.findMany({ where: { tournamentMatch: { tournamentId: id } } });
    expect(bookings.length).toBeGreaterThan(0);
    expect(new Set(bookings.map((booking) => booking.organizerUserId))).toEqual(new Set([owner.id]));
  });

  it("the Host and the Pitch Owner see the Price, and nobody else", async () => {
    const id = await openTournament();
    const marked = tournamentSchema.parse((await SENT.markPrice(id, owner)).body);
    const price = { amountMinor: PRICE, paymentStatus: "PAID_AT_VENUE" };
    const { displayName } = await prisma.user.findUniqueOrThrow({ where: { id: host.id } });
    expect(marked).toMatchObject({ hostId: host.id, host: { displayName }, price });
    const seenBy = async ({ token }: { token: string }) =>
      playerTournamentSchema.parse((await send("get", `${BASE}/${id}/player-view`, token)).body);
    expect((await seenBy(host)).price).toEqual(price);
    expect(await seenBy(captains[0]!)).toMatchObject({ host: { displayName }, price: null });

    // Both read the Entries.
    expect((await send("get", `${BASE}/${id}/entries`, host.token)).body).toHaveLength(8);
    expect((await send("get", `${BASE}/${id}/entries`, owner.token)).body).toHaveLength(8);
    expect((await send("get", `${BASE}/${id}/entries`, captains[0]!.token)).status).toBe(403);
    // Declining is the Host's too, like accepting.
    expect((await post(`${id}/entries/${await entryOf(id, waiting)}/decline`, owner)).status).toBe(403);
  });

  it("the Pitch Owner's list has the Players' tournaments once they open", async () => {
    const other = await createAccount("PITCH_OWNER");
    const pitch = await createTestPitch(other.id);
    const player = await createHost();
    const { id, respondBy } = await createOffer(player, other, pitch);
    const list = async () => hostedTournamentSchema.array().parse((await send("get", `${BASE}/hosted`, other.token)).body);
    expect(await list()).toEqual([]);

    const terms = { entryFeeAmountMinor: 500_000, prize: "A trophy", closesAt: algiersTime(5, 20).toISOString(), respondBy };
    expect((await answer(id, player, "confirm", terms)).status).toBe(200);
    const own = await createTestTournament(other.id);
    expect(await list()).toMatchObject([
      { id: own.id, hostId: other.id, price: null },
      { id, hostId: player.id, price: { amountMinor: PRICE, paymentStatus: "UNPAID" } },
    ]);
    // It isn't theirs to publish or to schedule.
    expect((await send("get", `${BASE}/hosted`, player.token)).status).toBe(403);
    await prisma.pitch.deleteMany({ where: { ownerId: other.id } });
    await prisma.tournament.deleteMany({ where: { pitchOwnerId: other.id } });
  });

  it("the Price counts in the Pitch Owner's Insights until they waive it, and the Entry Fees don't", async () => {
    const other = await createAccount("PITCH_OWNER");
    const { id } = await createTestTournament(other.id);
    await enterTestTeams(id, captains.slice(0, 2).map((captain) => captain.team));
    const income = async () => {
      const period = `startDay=${algiersDay(0)}&endDay=${algiersDay(20)}`;
      const res = await send("get", `/api/v1/bookings/owner/insights?${period}`, other.token);
      return insightsSchema.parse(res.body).tournaments;
    };
    // Their own tournament counts its Entry Fees.
    expect(await income()).toEqual({ takenAmountMinor: 0, unpaidAmountMinor: 1_000_000, unpaidCount: 2 });

    await giveToHost(id);
    await prisma.tournamentEntry.updateMany({ where: { tournamentId: id }, data: { paymentStatus: "PAID_AT_VENUE" } });
    const owed = { takenAmountMinor: 0, unpaidAmountMinor: PRICE, unpaidCount: 1 };
    expect(await income()).toEqual(owed);
    await SENT.markPrice(id, other);
    expect(await income()).toEqual({ takenAmountMinor: PRICE, unpaidAmountMinor: 0, unpaidCount: 0 });

    // A cancellation doesn't settle it: the Pitch Owner decides.
    const mark = (paymentStatus: string) => send("patch", `${BASE}/${id}/price/payment`, other.token, { paymentStatus });
    await mark("UNPAID");
    await command<Tournament>(`${id}/cancel`, host.token, { reason: "Too few Teams" });
    expect(await income()).toEqual(owed);
    expect((await mark("WAIVED")).status).toBe(200);
    expect(await income()).toEqual({ takenAmountMinor: 0, unpaidAmountMinor: 0, unpaidCount: 0 });

    const own = await createTestTournament(other.id);
    const none = await send("patch", `${BASE}/${own.id}/price/payment`, other.token, { paymentStatus: "PAID_AT_VENUE" });
    expect([none.status, none.body.message]).toEqual([409, "This tournament has no Price"]);
    await prisma.pitch.deleteMany({ where: { ownerId: other.id } });
    await prisma.tournament.deleteMany({ where: { pitchOwnerId: other.id } });
  });
});
