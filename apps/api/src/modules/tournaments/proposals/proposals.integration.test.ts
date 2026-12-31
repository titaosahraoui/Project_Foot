import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  playerTournamentSchema,
  tournamentHostingSchema,
  tournamentProposalSchema,
  type ConfirmTournamentOfferInput,
  type TournamentHosting,
  type TournamentProposal,
} from "@footconnect/shared";
import { prisma } from "../../../lib/prisma";
import { withTransaction } from "../../../lib/transaction";
import { disconnectTestDependencies } from "../../../test/integration-helpers";
import { clearMatchWorld, createAcceptedChallenge, createTestTeam } from "../../../test/match-world";
import { createAccount, runJob, send, tellEveryone, type Account } from "../../../test/tournament-play";
import {
  algiersDay,
  answer,
  createHost,
  createOffer,
  createProposal,
  createTestPitch,
  offerFor,
  proposalFor,
  propose,
  type Host,
} from "../../../test/tournament-proposals";
import { algiersTime, createTestTournament } from "../../../test/tournament-world";
import { pushGroupOf } from "../../notifications/push/push-message";
import { lockTournamentById } from "../tournaments.repository";
import { reconcileLifecycleDeadlines } from "../../../workers/lifecycle.worker";

const BASE = "/api/v1/tournaments";
const PROPOSALS = `${BASE}/proposals`;
const HOUR_MS = 3_600_000;

describe("Tournament proposals (#379)", { timeout: 60_000 }, () => {
  let owner: Account;
  let pitchId: string;

  beforeAll(async () => {
    owner = await createAccount("PITCH_OWNER");
    pitchId = await createTestPitch(owner.id);
  });

  afterAll(async () => {
    await clearMatchWorld();
    await disconnectTestDependencies();
  });

  const hosting = async ({ token }: Account): Promise<TournamentHosting> =>
    tournamentHostingSchema.parse((await send("get", `${BASE}/hosting`, token)).body);
  const read = (id: string, { token }: Account) => send("get", `${PROPOSALS}/${id}`, token);
  const heldOn = (pitch: string) => prisma.tournamentMatch.count({ where: { pitchId: pitch, holdsTime: true } });
  /** A Team without a match has its reliability worked out, and so dated, at each read. */
  const withoutTeam = ({ team: _team, ...proposal }: TournamentProposal) => proposal;

  describe("Who can host", () => {
    it("a Captain whose Team has a Verified Result, with that Team", async () => {
      const host = await createHost();
      expect(await hosting(host)).toMatchObject({ teams: [{ id: host.team.id }], refusal: null, current: null });

      const res = await propose(host, proposalFor(host, pitchId, { message: "We played here last summer" }));
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const proposal = tournamentProposalSchema.parse(res.body);
      expect(proposal).toMatchObject({
        status: "PROPOSED",
        hostId: host.id,
        pitchOwnerId: owner.id,
        city: "ALGIERS",
        name: "Bab El Oued Cup",
        places: 8,
        firstDay: algiersDay(8),
        lastDay: algiersDay(14),
        team: { id: host.team.id },
        pitch: { id: pitchId },
        message: "We played here last summer",
        declineReason: null,
        offer: null,
      });
      const hoursToAnswer = (Date.parse(proposal.respondBy!) - Date.parse(proposal.createdAt)) / HOUR_MS;
      expect(hoursToAnswer).toBeCloseTo(72, 1);
    });

    it("not without a Verified Result, nor someone who isn't the Captain", async () => {
      const newcomer = await createAccount("PLAYER");
      const team = await createTestTeam([newcomer.id]);
      expect(await hosting(newcomer)).toEqual({ teams: [], refusal: "NO_VERIFIED_RESULT", current: null });
      const early = await propose(newcomer, proposalFor({ ...newcomer, team }, pitchId));
      expect([early.status, early.body.message]).toEqual([
        422,
        "Your Team needs a Verified Result before you can host a tournament",
      ]);

      const other = await createAccount("PLAYER");
      expect((await hosting(other)).refusal).toBe("NOT_A_CAPTAIN");
      const { team: notTheirs } = await createHost();
      expect((await propose(other, proposalFor({ ...other, team: notTheirs }, pitchId))).status).toBe(403);
      expect((await propose(owner, proposalFor({ ...owner, team: notTheirs }, pitchId))).status).toBe(403);
    });

    it("one at a time, counting a proposal that waits for an answer", async () => {
      const host = await createHost();
      const first = await createProposal(host, pitchId);
      expect(await hosting(host)).toMatchObject({
        refusal: "ALREADY_HOSTING",
        current: { id: first.id, name: "Bab El Oued Cup", status: "PROPOSED", respondBy: first.respondBy },
      });
      const second = await propose(host, proposalFor(host, pitchId));
      expect([second.status, second.body.message]).toEqual([409, "You already host Bab El Oued Cup"]);

      // One that has opened counts until its last match.
      const hostOfOpen = await createHost();
      const { id } = await createTestTournament(owner.id);
      await prisma.tournament.update({ where: { id }, data: { hostId: hostOfOpen.id } });
      expect(await hosting(hostOfOpen)).toMatchObject({ refusal: "ALREADY_HOSTING", current: { id, status: "OPEN" } });
      expect((await propose(hostOfOpen, proposalFor(hostOfOpen, pitchId))).status).toBe(409);
      await prisma.tournamentMatch.deleteMany({ where: { tournamentId: id, number: { gt: 1 } } });
      const past = { startAt: new Date(Date.now() - 2 * HOUR_MS), endAt: new Date(Date.now() - HOUR_MS) };
      await prisma.tournamentMatch.updateMany({ where: { tournamentId: id }, data: past });
      await prisma.tournament.update({ where: { id }, data: { status: "DRAWN" } });
      expect(await hosting(hostOfOpen)).toMatchObject({ refusal: null, current: null });
    });

    it("sent twice together, one proposal is made", async () => {
      const host = await createHost();
      const input = proposalFor(host, pitchId);
      const same = randomUUID();
      const [a, b] = await Promise.all([propose(host, input, same), propose(host, input, same)]);
      expect([a.status, b.status]).toEqual([201, 201]);
      expect(a.body.id).toBe(b.body.id);

      const busy = await createHost();
      const results = await Promise.all([1, 2, 3].map(() => propose(busy, proposalFor(busy, pitchId))));
      expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409]);
    });
  });

  describe("The Pitch Owner's answer", () => {
    it("lists what waits for an answer, for that Pitch Owner only", async () => {
      const boss = await createAccount("PITCH_OWNER");
      const theirs = await createTestPitch(boss.id);
      const [first, second] = [await createProposal(await createHost(), theirs), await createProposal(await createHost(), theirs)];
      await answer(second.id, boss, "decline", { reason: "Closed that week" });
      const list = await send("get", PROPOSALS, boss.token);
      expect(list.body.map(withoutTeam)).toEqual([withoutTeam(first)]);
      expect((await send("get", PROPOSALS, owner.token)).body.map((p: { id: string }) => p.id)).not.toContain(first.id);

      const stranger = await createHost();
      expect((await send("get", PROPOSALS, stranger.token)).status).toBe(403);
      for (const account of [owner, stranger]) expect((await read(first.id, account)).status).toBe(403);
      expect((await read(randomUUID(), boss)).status).toBe(404);
    });

    it("declines with a reason, and the Captain can propose again", async () => {
      const host = await createHost();
      const { id } = await createProposal(host, pitchId);
      expect((await answer(id, owner, "decline", { reason: " " })).status).toBe(400);
      for (const other of [host, await createAccount("PITCH_OWNER"), await createAccount("ADMIN")]) {
        expect((await answer(id, other, "decline", { reason: "No" })).status).toBe(403);
      }
      const declined = await answer(id, owner, "decline", { reason: "Closed that week" });
      expect(declined.body).toMatchObject({ status: "DECLINED", declineReason: "Closed that week", respondBy: null });
      // Again, with another reason: the first one stays.
      const again = await answer(id, owner, "decline", { reason: "Something else" });
      expect(withoutTeam(again.body)).toEqual(withoutTeam(declined.body));
      expect((await answer(id, owner, "offer", offerFor([pitchId]))).status).toBe(409);
      expect((await hosting(host)).current).toBeNull();
      await createProposal(host, pitchId);
    });

    it("an offer holds its times, for one Price, until the Host has answered", async () => {
      const host = await createHost();
      const pitch = await createTestPitch(owner.id);
      const { id } = await createProposal(host, pitch);
      expect(await heldOn(pitch)).toBe(0);

      const res = await answer(id, owner, "offer", offerFor([pitch]));
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      const offered = tournamentProposalSchema.parse(res.body);
      expect(offered).toMatchObject({
        status: "OFFERED",
        offer: { durationMinutes: 60, priceAmountMinor: 6_000_000, currency: "DZD", pitches: [{ id: pitch }] },
      });
      expect(offered.offer!.matches).toHaveLength(15);
      expect((Date.parse(offered.respondBy!) - Date.now()) / HOUR_MS).toBeCloseTo(48, 1);
      expect(await heldOn(pitch)).toBe(15);
      expect(withoutTeam((await read(id, host)).body)).toEqual(withoutTeam(offered));

      // It is no tournament yet, for anybody.
      expect((await send("get", `${BASE}/${id}`, owner.token)).status).toBe(404);
      expect((await send("get", `${BASE}/${id}/player-view`, host.token)).status).toBe(404);
      expect((await send("get", `${BASE}/hosted`, owner.token)).body.map((t: { id: string }) => t.id)).not.toContain(id);
      expect((await send("post", `${BASE}/${id}/cancel`, owner.token, { reason: "Rain" }, randomUUID())).status).toBe(404);

      // It can't change under the Host: the Pitch Owner withdraws it, and makes another.
      expect((await answer(id, owner, "offer", offerFor([pitch], { priceAmountMinor: 1 }))).status).toBe(409);
      expect((await answer(id, owner, "decline", { reason: "No" })).status).toBe(409);
      expect((await answer(id, host, "withdraw-offer")).status).toBe(403);
      const withdrawn = await answer(id, owner, "withdraw-offer");
      expect(withdrawn.body).toMatchObject({ status: "PROPOSED", offer: null });
      expect(await heldOn(pitch)).toBe(0);
      expect((await answer(id, owner, "offer", offerFor([pitch], { priceAmountMinor: 0 }))).body.offer.priceAmountMinor).toBe(0);
    });

    it("refuses times something else has, and a schedule that leaves no time for the answers", async () => {
      const host = await createHost();
      const pitch = await createTestPitch(owner.id);
      const { id } = await createProposal(host, pitch);
      const offer = offerFor([pitch]);

      const early = await answer(id, owner, "offer", offerFor([pitch], { firstDay: 3 }));
      expect([early.status, early.body.message]).toEqual([
        422,
        "The first match must be at least 4 days away: the Host has 48 hours to answer, and entries close 48 hours before it",
      ]);
      expect((await answer(id, owner, "offer", { ...offer, matches: offer.matches.slice(1) })).status).toBe(400);
      const theirs = await createTestPitch((await createAccount("PITCH_OWNER")).id);
      expect((await answer(id, owner, "offer", offerFor([theirs]))).status).toBe(403);
      const inOran = await prisma.pitch.update({
        where: { id: await createTestPitch(owner.id) },
        data: { lat: 35.7, lng: -0.63, city: "Oran" },
      });
      expect((await answer(id, owner, "offer", offerFor([inOran.id]))).body.message).toBe(
        "Choose Pitches in the City the Host asked for",
      );

      // Another offer has these times.
      await createOffer(await createHost(), owner, pitch);
      const refused = await answer(id, owner, "offer", { ...offer, acceptWarnings: true });
      expect(refused.status).toBe(409);
      expect(refused.body.code).toBe("INVENTORY_CONFLICT");
      expect(refused.body.details.matches[0].clashes).toMatchObject([{ kind: "TOURNAMENT_MATCH" }]);
      expect((await read(id, owner)).body.status).toBe("PROPOSED");
    });

    it("an offer and a Booking request for one of its times never both succeed", async () => {
      const [home, away] = [await createHost(), await createHost()];
      const results = await Promise.all(
        Array.from({ length: 10 }, async (_, i) => {
          const pitch = await createTestPitch(owner.id);
          const host = await createHost();
          const { id } = await createProposal(host, pitch);
          const offer = offerFor([pitch]);
          const startAt = new Date(offer.matches[i]!.startAt);
          const { id: gameOptionId } = await prisma.gameOption.findFirstOrThrow({ where: { pitchId: pitch } });
          const challengeId = await createAcceptedChallenge(home.team, away.team, startAt);
          const book = () =>
            send(
              "post",
              "/api/v1/bookings",
              home.token,
              { challengeId, pitchId: pitch, gameOptionId, startAt: startAt.toISOString() },
              randomUUID(),
            );
          return Promise.all([
            setTimeout((i % 3) * 8).then(() => answer(id, owner, "offer", offer)),
            setTimeout((i % 4) * 6).then(book),
          ]);
        }),
      );
      for (const [offered, booked] of results) {
        expect([[200, 409], [409, 201]], JSON.stringify([offered.body, booked.body])).toContainEqual([
          offered.status,
          booked.status,
        ]);
      }
    });
  });

  describe("The Host's answer", () => {
    const terms = (proposal: TournamentProposal, change: object = {}): ConfirmTournamentOfferInput => ({
      entryFeeAmountMinor: 800_000,
      prize: "60 000 DZD",
      closesAt: algiersTime(5, 20).toISOString(),
      respondBy: proposal.respondBy!,
      ...change,
    });
    async function offered() {
      const host = await createHost();
      const pitch = await createTestPitch(owner.id);
      return { host, pitch, proposal: await createOffer(host, owner, pitch) };
    }

    it("confirms with the Entry Fee, the prize and the closing date, and entries open once", async () => {
      const { host, pitch, proposal } = await offered();
      const { id } = proposal;
      expect((await answer(id, await createHost(), "confirm", terms(proposal))).status).toBe(403);
      expect((await answer(id, owner, "confirm", terms(proposal))).status).toBe(403);
      const late = await answer(id, host, "confirm", terms(proposal, { closesAt: algiersTime(7, 20).toISOString() }));
      expect([late.status, late.body.message]).toEqual([
        422,
        "Entries close at least 48 hours before the first match",
      ]);
      expect((await answer(id, host, "confirm", terms(proposal, { closesAt: new Date().toISOString() }))).status).toBe(422);

      const same = randomUUID();
      const answers = await Promise.all([
        answer(id, host, "confirm", terms(proposal), same),
        answer(id, host, "confirm", terms(proposal), same),
        answer(id, host, "confirm", terms(proposal)),
      ]);
      for (const res of answers) expect(res.body, JSON.stringify(res.body)).toMatchObject({ id, status: "CONFIRMED" });

      const page = playerTournamentSchema.parse((await send("get", `${BASE}/${id}/player-view`, host.token)).body);
      expect(page).toMatchObject({
        status: "OPEN",
        hostId: host.id,
        pitchOwnerId: owner.id,
        entryFeeAmountMinor: 800_000,
        prize: "60 000 DZD",
        note: null,
        closesAt: algiersTime(5, 20).toISOString(),
        durationMinutes: 60,
        host: { displayName: "Test User" },
      });
      expect(page.matches.map(({ startAt }) => startAt)).toEqual(proposal.offer!.matches.map(({ startAt }) => startAt));
      expect(await heldOn(pitch)).toBe(15);
      expect(await prisma.tournament.count({ where: { hostId: host.id } })).toBe(1);
      expect(await hosting(host)).toMatchObject({ refusal: "ALREADY_HOSTING", current: { id, status: "OPEN", respondBy: null } });
      expect((await answer(id, owner, "withdraw-offer")).status).toBe(409);
      expect((await answer(id, host, "refuse", { respondBy: proposal.respondBy })).status).toBe(409);
    });

    it("never confirms an offer the Host hasn't seen", async () => {
      const { host, pitch, proposal } = await offered();
      await answer(proposal.id, owner, "withdraw-offer");
      const gone = await answer(proposal.id, host, "confirm", terms(proposal));
      expect([gone.status, gone.body.message]).toEqual([409, "The Pitch Owner withdrew this offer"]);
      await answer(proposal.id, owner, "offer", offerFor([pitch], { priceAmountMinor: 9_000_000 }));
      const unseen = await answer(proposal.id, host, "confirm", terms(proposal));
      expect([unseen.status, unseen.body.message]).toEqual([409, "The Pitch Owner made a new offer. Look at it first"]);
      expect((await read(proposal.id, host)).body.status).toBe("OFFERED");
    });

    it("refuses the offer, or takes the proposal back, and its times are free", async () => {
      const { host, pitch, proposal } = await offered();
      expect((await answer(proposal.id, await createHost(), "refuse", { respondBy: proposal.respondBy })).status).toBe(403);
      const beforeTheOffer = new Date(Date.parse(proposal.respondBy!) + 24 * HOUR_MS).toISOString();
      const stale = await answer(proposal.id, host, "refuse", { respondBy: beforeTheOffer });
      expect([stale.status, stale.body.message]).toEqual([409, "The Pitch Owner made a new offer. Look at it first"]);
      const refused = await answer(proposal.id, host, "refuse", { respondBy: proposal.respondBy });
      expect(refused.body).toMatchObject({ status: "REFUSED", offer: null, respondBy: null });
      expect((await answer(proposal.id, host, "refuse", { respondBy: proposal.respondBy })).body.status).toBe("REFUSED");
      expect(await heldOn(pitch)).toBe(0);
      expect((await answer(proposal.id, host, "confirm", terms(proposal))).status).toBe(409);

      const { id, respondBy } = await createProposal(host, pitch);
      expect((await answer(id, host, "refuse", { respondBy })).body.status).toBe("REFUSED");
      expect((await answer(id, owner, "offer", offerFor([pitch]))).body.message).toBe(
        "The Host doesn't want this tournament any more",
      );
      expect((await hosting(host)).current).toBeNull();
    });
  });

  describe("When nobody answers", () => {
    const setDeadline = (id: string, hours: number) =>
      prisma.tournament.update({ where: { id }, data: { respondBy: new Date(Date.now() + hours * HOUR_MS) } });
    const queuedAtStart = async (id: string) =>
      (await reconcileLifecycleDeadlines()).deadlines.filter((job) => job.resourceId === id).map((job) => job.jobName);

    it.each(["PROPOSED", "OFFERED"] as const)("one %s expires at its deadline, once, and its times are free", async (status) => {
      const host = await createHost();
      const pitch = await createTestPitch(owner.id);
      const { id, respondBy } =
        status === "PROPOSED" ? await createProposal(host, pitch) : await createOffer(host, owner, pitch);
      expect(await queuedAtStart(id)).toEqual(["tournament-answer-deadline", "tournament-answer-reminder"]);
      expect(await runJob("tournament-answer-deadline", id)).toEqual({ expired: false });

      await setDeadline(id, -0.1);
      // Also before the job has run.
      expect((await read(id, host)).body).toMatchObject({ status: "EXPIRED", offer: null, respondBy: null });
      expect((await hosting(host)).refusal).toBeNull();
      const late =
        status === "PROPOSED"
          ? await answer(id, owner, "offer", offerFor([pitch]))
          : await answer(id, host, "refuse", { respondBy });
      expect([late.status, late.body.message]).toEqual([409, "The time to answer has passed"]);

      const outcomes = await Promise.all([1, 2].map(() => runJob("tournament-answer-deadline", id)));
      expect(outcomes).toEqual(expect.arrayContaining([{ expired: true }, { expired: false }]));
      expect(await prisma.tournamentMatch.count({ where: { tournamentId: id } })).toBe(0);
      expect((await read(id, owner)).body.status).toBe("EXPIRED");
      expect(await queuedAtStart(id)).toEqual([]);
    });

    it.each(["confirm", "withdraw-offer"] as const)("a %s sent just in time never leaves the Host with two", async (command) => {
      const host = await createHost();
      const pitch = await createTestPitch(owner.id);
      const { id } = await createOffer(host, owner, pitch);
      const { respondBy } = await setDeadline(id, 0.3 / 3600);
      const answers = await withTransaction(async (tx) => {
        await lockTournamentById(id, tx);
        const terms = { entryFeeAmountMinor: 0, prize: "A trophy", closesAt: algiersTime(5, 20).toISOString(), respondBy };
        const late = command === "confirm" ? answer(id, host, command, terms) : answer(id, owner, command);
        // The request has come in, and then its time runs out while it waits.
        const sent = late.then((res) => res);
        await setTimeout(400);
        const next = propose(host, proposalFor(host, pitch)).then((res) => res);
        await setTimeout(200);
        return [sent, next];
      });
      expect((await Promise.all(answers)).map((res) => res.status)).toEqual([409, 201]);
    });

    it("the job of an offer that was withdrawn does nothing", async () => {
      const host = await createHost();
      const pitch = await createTestPitch(owner.id);
      const { id, respondBy } = await createOffer(host, owner, pitch);
      await answer(id, owner, "withdraw-offer");
      expect(await runJob("tournament-answer-deadline", id, new Date(respondBy!))).toEqual({ expired: false });
      expect((await read(id, host)).body.status).toBe("PROPOSED");
    });
  });

  describe("Who is told", () => {
    /** What someone was told about one proposal, in order, once every message is sent. */
    async function told({ id: recipientUserId }: Account, resourceId: string) {
      await tellEveryone();
      const messages = await prisma.notification.findMany({
        where: { recipientUserId, resourceId },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      });
      return messages.map(({ type, body, resourceType }) => ({ type, body, resourceType }));
    }
    const about = "tournament_proposal";
    const cup = "Bab El Oued Cup";
    const names = async (host: Host, pitch: string) => ({
      team: (await prisma.team.findUniqueOrThrow({ where: { id: host.team.id } })).name,
      place: (await prisma.pitch.findUniqueOrThrow({ where: { id: pitch } })).name,
    });

    it("the Pitch Owner hears of the proposal and what the Host answered, and the Host of the offer", async () => {
      const [host, other] = [await createHost(), await createHost()];
      const pitch = await createTestPitch(owner.id);
      const { team, place } = await names(host, pitch);
      const offered = await createOffer(host, owner, pitch);
      const { id, respondBy } = offered;
      const [proposed] = await told(owner, id);
      expect(proposed).toMatchObject({ type: "TOURNAMENT_PROPOSED", resourceType: about });
      expect(proposed!.body).toContain(`${team} wants to host ${cup} at ${place}, for 8 Teams. Answer by `);
      const [offer] = await told(host, id);
      expect(offer).toMatchObject({ type: "TOURNAMENT_OFFERED", resourceType: about });
      expect(offer!.body).toContain(`${cup}: a time for every match, for 60,000 DZD. Answer by `);

      const closesAt = algiersTime(5, 20).toISOString();
      const confirmed = await answer(id, host, "confirm", { entryFeeAmountMinor: 0, prize: "A trophy", closesAt, respondBy });
      expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
      expect((await told(owner, id)).at(-1)).toEqual({
        type: "TOURNAMENT_OFFER_CONFIRMED",
        body: `The Host took your offer for ${cup}. It's open for entries.`,
        resourceType: "tournament",
      });
      // The Captains it can interest hear that it opened, and the Host knows.
      expect((await told(other, id)).map(({ type }) => type)).toEqual(["TOURNAMENT_OPENED"]);
      expect(await told(host, id)).toHaveLength(1);
      expect([pushGroupOf("TOURNAMENT_OFFERED"), pushGroupOf("TOURNAMENT_PROPOSED")]).toEqual(["challengesAndBookings", null]);

      const refusing = await createHost();
      const second = await createOffer(refusing, owner, await createTestPitch(owner.id));
      await answer(second.id, refusing, "refuse", { respondBy: second.respondBy });
      expect((await told(owner, second.id)).at(-1)).toEqual({
        type: "TOURNAMENT_OFFER_REFUSED",
        body: `The Host refused your offer for ${cup}. Its times are free again.`,
        resourceType: about,
      });
    });

    it("nobody hears of a proposal or an offer taken back before its message went out", async () => {
      const host = await createHost();
      const pitch = await createTestPitch(owner.id);
      const proposal = await createProposal(host, pitch);
      await answer(proposal.id, host, "refuse", { respondBy: proposal.respondBy });
      expect(await told(owner, proposal.id)).toEqual([]);
      const { id } = await createOffer(host, owner, pitch);
      await answer(id, owner, "withdraw-offer");
      expect(await told(host, id)).toEqual([]);
      // The next offer has its own message.
      await answer(id, owner, "offer", offerFor([pitch]));
      expect((await told(host, id)).map(({ type }) => type)).toEqual(["TOURNAMENT_OFFERED"]);
    });

    it("the Host hears that it was declined, or that nobody answered", async () => {
      const host = await createHost();
      const pitch = await createTestPitch(owner.id);
      const declined = await createProposal(host, pitch);
      await answer(declined.id, owner, "decline", { reason: "Closed that week" });
      expect(await told(host, declined.id)).toEqual([
        { type: "TOURNAMENT_PROPOSAL_DECLINED", body: `The Pitch Owner declined ${cup}: “Closed that week”`, resourceType: about },
      ]);

      const past = { respondBy: new Date(Date.now() - 1000) };
      const { id } = await createProposal(host, pitch);
      await prisma.tournament.update({ where: { id }, data: past });
      await runJob("tournament-answer-deadline", id);
      expect((await told(host, id)).map(({ type }) => type)).toEqual(["TOURNAMENT_PROPOSAL_EXPIRED"]);

      const offered = await createOffer(host, owner, pitch);
      await prisma.tournament.update({ where: { id: offered.id }, data: past });
      await runJob("tournament-answer-deadline", offered.id);
      expect((await told(owner, offered.id)).map(({ type }) => type)).toEqual([
        "TOURNAMENT_PROPOSED",
        "TOURNAMENT_OFFER_EXPIRED",
      ]);
    });

    it("whoever has to answer is reminded once, 12 hours before the deadline", async () => {
      const host = await createHost();
      const pitch = await createTestPitch(owner.id);
      const remind = async (id: string) => {
        const { respondBy } = await prisma.tournament.findUniqueOrThrow({ where: { id } });
        const at = (hours: number) => new Date(respondBy!.getTime() - hours * HOUR_MS);
        expect(await runJob("tournament-answer-reminder", id, at(13))).toEqual({ sent: false });
        expect(await runJob("tournament-answer-reminder", id, at(12))).toEqual({ sent: true });
        expect(await runJob("tournament-answer-reminder", id, at(12))).toEqual({ sent: false });
      };
      const { id } = await createProposal(host, pitch);
      await remind(id);
      expect((await told(owner, id)).map(({ type }) => type)).toEqual([
        "TOURNAMENT_PROPOSAL_REMINDER",
        "TOURNAMENT_PROPOSED",
      ]);
      await answer(id, owner, "offer", offerFor([pitch]));
      await remind(id);
      expect((await told(host, id)).map(({ type }) => type)).toEqual(["TOURNAMENT_OFFER_REMINDER", "TOURNAMENT_OFFERED"]);
      // Another offer is another thing to answer.
      await answer(id, owner, "withdraw-offer");
      await answer(id, owner, "offer", offerFor([pitch]));
      await remind(id);
    });
  });
});
