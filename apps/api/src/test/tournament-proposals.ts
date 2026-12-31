import { randomUUID } from "node:crypto";
import type { OfferTournamentInput, ProposeTournamentInput, TournamentProposal } from "@footconnect/shared";
import { addDays, dayOf } from "../lib/algiers-day";
import { prisma } from "../lib/prisma";
import { proposeSchedule } from "../modules/tournaments/schedule";
import { createTestTeam, type TestTeam } from "./match-world";
import { createAccount, send, type Account } from "./tournament-play";

/** A Player's tournament over the API, from the proposal to the day entries open (Spec 27). */

const BASE = "/api/v1/tournaments";
const PROPOSALS = `${BASE}/proposals`;
/** The first evening proposed, in days after today. */
export const FIRST_PROPOSED_DAY = 8;
export const algiersDay = (days: number) => addDays(dayOf(new Date()), days);

export interface Host extends Account {
  team: TestTeam;
}

/** A Captain whose Team has played a match, so they can host. */
export async function createHost(): Promise<Host> {
  const account = await createAccount("PLAYER");
  return { ...account, team: await createTestTeam([account.id], { elo: 1000, matchesPlayed: 1 }) };
}

/** Open every day from 08:00 to 23:00, with a 5v5 of 60 minutes at 4,000 DZD. */
export async function createTestPitch(ownerId: string, change: { isActive?: boolean; lat?: number } = {}): Promise<string> {
  const { id } = await prisma.pitch.create({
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
      ...change,
    },
  });
  return id;
}

/** 8 Teams, on any evening of a week. */
export const proposalFor = (
  host: Host,
  pitchId: string,
  change: Partial<ProposeTournamentInput> = {},
): ProposeTournamentInput => ({
  teamId: host.team.id,
  pitchId,
  name: "Bab El Oued Cup",
  format: "FIVE_A_SIDE",
  places: 8,
  firstDay: algiersDay(FIRST_PROPOSED_DAY),
  lastDay: algiersDay(FIRST_PROPOSED_DAY + 6),
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  ...change,
});

export const propose = (host: Account, input: ProposeTournamentInput, key: string = randomUUID()) =>
  send("post", PROPOSALS, host.token, input, key);

/** Sends one, and returns it. */
export async function createProposal(
  host: Host,
  pitchId: string,
  change: Partial<ProposeTournamentInput> = {},
): Promise<TournamentProposal> {
  const res = await propose(host, proposalFor(host, pitchId, change));
  if (res.status !== 201) throw new Error(`Proposing answered ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body;
}

/** Every match of 8 Teams, four an evening from 18:00, on one Pitch or several. */
export function offerFor(
  pitchIds: string[],
  { firstDay = FIRST_PROPOSED_DAY, ...change }: { firstDay?: number } & Partial<OfferTournamentInput> = {},
): OfferTournamentInput {
  const matches = proposeSchedule({
    places: 8,
    durationMinutes: 60,
    pitches: pitchIds.map((id) => ({ id, bufferMinutes: 0 })),
    days: Array.from({ length: 5 }, (_, i) => algiersDay(firstDay + i)),
    startMinute: 18 * 60,
    endMinute: 22 * 60,
    notBefore: new Date(),
    isFree: () => true,
  });
  return {
    durationMinutes: 60,
    priceAmountMinor: 6_000_000,
    matches: matches.map(({ number, pitchId, startAt }) => ({ number, pitchId, startAt: startAt.toISOString() })),
    ...change,
  };
}

/** One of the commands on a proposal, with a key of its own. */
export const answer = (id: string, { token }: Account, command: string, body: object = {}, key: string = randomUUID()) =>
  send("post", `${PROPOSALS}/${id}/${command}`, token, body, key);

/** A proposal the Pitch Owner has made an offer for, on the Pitch asked for. */
export async function createOffer(host: Host, owner: Account, pitchId: string): Promise<TournamentProposal> {
  const { id } = await createProposal(host, pitchId);
  const res = await answer(id, owner, "offer", offerFor([pitchId]));
  if (res.status !== 200) throw new Error(`The offer answered ${res.status}: ${JSON.stringify(res.body)}`);
  return res.body;
}
