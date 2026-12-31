import {
  divisionName,
  TOURNAMENT_DAY_STARTS_AT_MINUTE,
  TOURNAMENT_DRAW_HOURS,
  TOURNAMENT_ENTRIES_CLOSE_HOURS,
  TOURNAMENT_MIN_TEAMS,
  tournamentActions,
  type HostedTournament,
  type Tournament,
  type TournamentAction,
  type TournamentEntry,
  type TournamentMatch,
} from "@footconnect/shared";
import { formatDzd } from "./formatMoney";
import { getFormatBadge } from "./formatPitch";
import { utcIsoToAlgiersLocal } from "./formatTime";
import { durationLabel } from "./pitchForm";

const HOUR_MS = 3_600_000;

/** "1 Team", "3 Teams", "15 matches". */
export const countOf = (count: number, one: string, many = `${one}s`): string => `${count} ${count === 1 ? one : many}`;

/** Where a tournament stands. `draw` is after entries close, while the draw hasn't been made. */
export type TournamentPhase = "open" | "draw" | "drawn" | "finished" | "cancelled";

export const PHASE_LABELS: Record<TournamentPhase, string> = {
  open: "Open for entries",
  draw: "Entries closed",
  drawn: "Draw made",
  finished: "Finished",
  cancelled: "Cancelled",
};

export function tournamentPhase({ status, closesAt, endAt }: Pick<HostedTournament, "status" | "closesAt" | "endAt">, now: Date): TournamentPhase {
  if (status === "CANCELLED") return "cancelled";
  if (status === "DRAWN") return new Date(endAt) <= now ? "finished" : "drawn";
  return new Date(closesAt) <= now ? "draw" : "open";
}

/** The tournaments to follow, by first match, and those that are over, the latest first. */
export function splitTournaments(tournaments: readonly HostedTournament[], now: Date): { current: HostedTournament[]; past: HostedTournament[] } {
  const isOver = (t: HostedTournament) => ["finished", "cancelled"].includes(tournamentPhase(t, now));
  const byStart = [...tournaments].sort((a, b) => a.startAt.localeCompare(b.startAt));
  return { current: byStart.filter((t) => !isOver(t)), past: byStart.filter(isOver).reverse() };
}

/** The first kick-off, and the end of the last match. */
export function tournamentDates(matches: readonly { startAt: string; endAt: string }[]): { startAt: string; endAt: string } {
  return {
    startAt: matches.map((m) => m.startAt).sort()[0]!,
    endAt: matches.map((m) => m.endAt).sort().at(-1)!,
  };
}

/** "5v5, 60 min, 8 places". */
export const tournamentTerms = (t: Pick<HostedTournament, "format" | "durationMinutes" | "places">): string =>
  `${getFormatBadge(t.format)}, ${durationLabel(t.durationMinutes)}, ${t.places} places`;

type Parties = Pick<HostedTournament, "hostId" | "pitchOwnerId">;

/** A Player is its Host, and pays the Price for the Pitches. The Pitch Owner takes over from one who leaves. */
export const isHostedByPlayer = ({ hostId, pitchOwnerId }: Parties): boolean => hostId !== pitchOwnerId;

/** What the Pitch Owner can do now. A Player who hosts has the rest, in the app. */
export const ownerActions = (tournament: Parties & Pick<HostedTournament, "status">): ReadonlySet<TournamentAction> =>
  tournamentActions(tournament, tournament.pitchOwnerId);

/** The Player who hosts, and what is up to them. */
export const hostCopy = ({ host, entryFeeAmountMinor }: Pick<HostedTournament, "host" | "entryFeeAmountMinor">): string =>
  `${host.displayName}, a Player. They ${entryFeeAmountMinor > 0 ? "collect the Entry Fee and " : ""}give the prize.`;

/** "5,000 DZD for each Team, paid at the venue". A Player who hosts collects it themselves. */
export const entryFeeCopy = (tournament: Parties & Pick<HostedTournament, "entryFeeAmountMinor" | "host">): string => {
  if (tournament.entryFeeAmountMinor === 0) return "Free";
  return `${formatDzd(tournament.entryFeeAmountMinor)} for each Team, paid ${isHostedByPlayer(tournament) ? `to ${tournament.host.displayName}` : "at the venue"}`;
};

/** Who gives a Team its Entry Fee back. */
export const refundCopy = (tournament: Parties & Pick<HostedTournament, "host">): string =>
  isHostedByPlayer(tournament) ? `Refunds are up to ${tournament.host.displayName}, outside FootConnect.` : "Refunds happen outside FootConnect.";

/** The latest that entries can close before this first kick-off. */
export const latestClosing = (firstKickOff: string): string =>
  new Date(Date.parse(firstKickOff) - TOURNAMENT_ENTRIES_CLOSE_HOURS * HOUR_MS).toISOString();

/** The earliest first kick-off when entries close then. */
export const earliestKickOff = (closesAt: string): string =>
  new Date(Date.parse(closesAt) + TOURNAMENT_ENTRIES_CLOSE_HOURS * HOUR_MS).toISOString();

/** Until then the draw is the Host's to make. */
export const drawDeadline = (closesAt: string): string => new Date(Date.parse(closesAt) + TOURNAMENT_DRAW_HOURS * HOUR_MS).toISOString();

export const canDraw = ({ places, accepted }: Pick<HostedTournament, "places" | "accepted">): boolean => accepted >= TOURNAMENT_MIN_TEAMS[places];

/** The matches of an empty place, which the draw drops: it leaves at most one in each group. */
export const matchesDropped = ({ places, accepted }: Pick<HostedTournament, "places" | "accepted">): number => (places - accepted) * 3;

/** A match before 06:00 counts with the evening before (YYYY-MM-DD). */
export const matchDay = (startAt: string): string =>
  utcIsoToAlgiersLocal(new Date(Date.parse(startAt) - TOURNAMENT_DAY_STARTS_AT_MINUTE * 60_000).toISOString()).dateStr;

/** Matches in the order they are played, by the evening they count with. */
export function matchesByDay<T extends { number: number; startAt: string }>(matches: readonly T[]): { day: string; matches: T[] }[] {
  const days = new Map<string, T[]>();
  for (const match of [...matches].sort((a, b) => a.startAt.localeCompare(b.startAt) || a.number - b.number)) {
    const day = matchDay(match.startAt);
    days.set(day, [...(days.get(day) ?? []), match]);
  }
  return [...days].map(([day, ofDay]) => ({ day, matches: ofDay }));
}

type MatchPlace = Pick<TournamentMatch, "stage" | "group" | "home" | "away"> & Partial<Pick<TournamentMatch, "homeTeam" | "awayTeam">>;

/** Where a Team comes from: "A1" stays, and "W13" is "Winner of 13". */
const placeLabel = (place: string) => (place.startsWith("W") ? `Winner of ${place.slice(1)}` : place);

/** The two Teams, or the places they come from while they aren't known: "A1 v B2". */
export const matchTeams = ({ home, away, homeTeam, awayTeam }: MatchPlace): string =>
  `${homeTeam?.name ?? placeLabel(home)} v ${awayTeam?.name ?? placeLabel(away)}`;

/** "Gold", or "Unranked" for a Team with no Division yet. */
export const teamDivision = ({ division }: Pick<TournamentEntry["team"], "division">): string => (division === null ? "Unranked" : divisionName(division));

export interface EntryLists {
  /** Oldest first. */
  waiting: TournamentEntry[];
  /** In the order of the draw once it's made. */
  accepted: TournamentEntry[];
  /** Declined, withdrawn or removed. */
  out: TournamentEntry[];
}

export function sortEntries(entries: readonly TournamentEntry[]): EntryLists {
  const inOrder = [...entries].sort((a, b) => a.askedAt.localeCompare(b.askedAt));
  const place = (entry: TournamentEntry) => `${entry.group ?? ""}${entry.place ?? ""}`;
  return {
    waiting: inOrder.filter((e) => e.state === "ASKED"),
    accepted: inOrder.filter((e) => e.state === "ACCEPTED").sort((a, b) => place(a).localeCompare(place(b))),
    out: inOrder.filter((e) => e.state !== "ASKED" && e.state !== "ACCEPTED"),
  };
}

export const paidTeams = (entries: readonly TournamentEntry[]): TournamentEntry[] => entries.filter((e) => e.paymentStatus === "PAID_AT_VENUE");

/** The numbers the Host follows, from the lists a tournament's page has. */
export function countEntries(entries: readonly TournamentEntry[]): Pick<HostedTournament, "waiting" | "accepted" | "paid"> {
  const { waiting, accepted } = sortEntries(entries);
  return { waiting: waiting.length, accepted: accepted.length, paid: paidTeams(entries).length };
}

/** "6 accepted, 3 waiting, 4 paid". A free tournament has nobody to pay. */
export const entryCounts = ({ accepted, waiting, paid, entryFeeAmountMinor }: Pick<HostedTournament, "accepted" | "waiting" | "paid" | "entryFeeAmountMinor">): string =>
  [`${accepted} accepted`, `${waiting} waiting`, entryFeeAmountMinor > 0 && `${paid} paid`].filter(Boolean).join(", ");

/** The tournament page's tabs, in the order they are shown. */
export const TOURNAMENT_TABS = ["teams", "schedule", "groups", "knockout"] as const;
export type TournamentTab = (typeof TOURNAMENT_TABS)[number];
export interface TournamentSearch {
  tab?: TournamentTab;
}

/** `validateSearch` for `/tournaments/$id`. */
export const parseTournamentSearch = (search: Record<string, unknown>): TournamentSearch => ({
  tab: TOURNAMENT_TABS.find((tab) => tab === search.tab),
});

/** What the page of a tournament needs from it to tell where it stands. */
export const phaseOf = (tournament: Pick<Tournament, "status" | "closesAt" | "matches">, now: Date): TournamentPhase =>
  tournamentPhase({ ...tournament, endAt: tournamentDates(tournament.matches).endAt }, now);
