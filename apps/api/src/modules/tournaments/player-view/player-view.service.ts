import {
  TOURNAMENT_KEPT_DAYS,
  type PlayerTournament,
  type PlayerTournaments,
  type TournamentSummary,
  type TournamentWon,
} from "@footconnect/shared";
import * as pitchesService from "../../pitches/pitches.service";
import * as teamsService from "../../teams/teams.service";
import * as usersService from "../../users/users.service";
import { findEntries } from "../entries/entries.repository";
import { isStillIn, winnerOf } from "../knockout";
import { requireTournament, toListed, toTournament } from "../tournaments.service";
import * as repo from "./player-view.repository";

const DAY_MS = 24 * 3_600_000;

const byStart = (a: TournamentSummary, b: TournamentSummary) => a.startAt.localeCompare(b.startAt);

/** Every Player sees the tournaments of their cities (Spec 26), and those of their Teams in any city. */
export async function listPlayerTournaments(userId: string, now: Date = new Date()): Promise<PlayerTournaments> {
  const [teamIds, { cities }] = await Promise.all([
    teamsService.getActiveTeamIds(userId),
    usersService.getProfile(userId),
  ]);
  const [own, current] = await Promise.all([
    repo.findTournamentsOfTeams({ teamIds, keptSince: new Date(now.getTime() - TOURNAMENT_KEPT_DAYS * DAY_MS) }),
    repo.findCurrentTournamentsIn({ cities: cities ?? [], now }),
  ]);
  const toSummary = (record: (typeof own)[number]): TournamentSummary => ({
    ...toListed(record),
    city: record.city,
    entries: record.entries.filter((entry) => teamIds.includes(entry.teamId)),
  });
  const isPast = ({ status, endAt }: TournamentSummary) => status === "CANCELLED" || new Date(endAt) <= now;
  const isOpen = ({ status, closesAt }: TournamentSummary) => status === "OPEN" && new Date(closesAt) > now;

  const yours = own.map(toSummary).sort(byStart);
  const ownIds = new Set(yours.map(({ id }) => id));
  const others = current.filter(({ id }) => !ownIds.has(id)).map(toSummary).sort(byStart);
  return {
    yours: [...yours.filter((t) => !isPast(t)), ...yours.filter(isPast).reverse()],
    inYourCities: [...others.filter(isOpen), ...others.filter((t) => !isOpen(t))],
  };
}

/** Any Player can open any tournament: the cities they play in are their own choice. */
export async function getPlayerTournament(
  userId: string,
  id: string,
  now: Date = new Date(),
): Promise<PlayerTournament> {
  const record = await requireTournament(id);
  const [tournament, entries, teamIds, host, pitches] = await Promise.all([
    toTournament(record),
    findEntries(id),
    teamsService.getActiveTeamIds(userId),
    usersService.getProfile(record.hostId),
    Promise.all([...new Set(record.matches.map((match) => match.pitchId))].map((pitchId) => pitchesService.getPitch(pitchId))),
  ]);
  const accepted = entries.filter((entry) => entry.state === "ACCEPTED").map((entry) => entry.teamId);
  const teams = await teamsService.getTeamsBatch(accepted);
  const booked = new Set(tournament.matches.filter((match) => match.bookingId).map((match) => match.id));
  const matches = record.matches.map((match) => ({ ...match, isBooked: booked.has(match.id) }));

  const canWithdraw = ({ state, teamId }: (typeof entries)[number]) => {
    if (state !== "ASKED" && state !== "ACCEPTED") return false;
    return record.status === "OPEN" || (record.status === "DRAWN" && isStillIn(matches, teamId, now));
  };
  return {
    ...tournament,
    host: { displayName: host.displayName },
    pitches: pitches.map(({ id: pitchId, name, address }) => ({ id: pitchId, name, address })),
    teams: accepted.map((teamId) => {
      const { name, logoUrl } = teams.get(teamId)!;
      return { id: teamId, name, logoUrl };
    }),
    entries: entries
      .filter((entry) => teamIds.includes(entry.teamId))
      .map((entry) => ({
        id: entry.id,
        teamId: entry.teamId,
        state: entry.state,
        paymentStatus: entry.paymentStatus,
        removalReason: entry.removalReason,
        canWithdraw: canWithdraw(entry),
      })),
  };
}

export async function listTournamentsWon(teamId: string): Promise<TournamentWon[]> {
  const finals = await repo.findFinalsOf(teamId);
  return finals.filter((final) => winnerOf(final) === teamId).map((final) => final.tournament);
}
