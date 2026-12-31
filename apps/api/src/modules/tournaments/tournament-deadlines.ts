import { TOURNAMENT_DRAW_HOURS, TOURNAMENT_MIN_TEAMS, type TournamentPlaces } from "@footconnect/shared";
import { tryEnqueueLifecycleJob } from "../../lib/queue";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import * as matchesService from "../matches/matches.service";
import * as entriesRepo from "./entries/entries.repository";
import { lockTeamsAndPitches, teamIdsOf, updateMatches } from "./pairings";
import { addMinutes } from "./schedule";
import { announceCancellation, announceEntriesClosed, announceEntry } from "./tournament-messages";
import * as repo from "./tournaments.repository";
import { logTransition, makeDraw, requireTournament } from "./tournaments.service";

/**
 * What happens to a tournament when nobody does anything. Every job reads the tournament again with
 * it locked, and goes by the real time: a late one does the same, and a second one does nothing.
 */

interface OpenTournament {
  id: string;
  closesAt: Date;
}

const drawDeadline = ({ closesAt }: OpenTournament) => addMinutes(closesAt, TOURNAMENT_DRAW_HOURS * 60);

/** Queues the end of its entries and of the time for the draw. Moving the closing date queues new ones. */
export async function queueTournamentDeadlines(tournament: OpenTournament): Promise<void> {
  await Promise.all([
    tryEnqueueLifecycleJob("tournament-entries-close", tournament.id, tournament.closesAt),
    tryEnqueueLifecycleJob("tournament-draw", tournament.id, drawDeadline(tournament)),
  ]);
}

function withLockedTournament<T>(
  id: string,
  work: (tournament: repo.TournamentRecord, tx: RepositoryContext) => Promise<T>,
): Promise<T> {
  return withTransaction(async (tx) => {
    await repo.lockTournamentById(id, tx);
    return work(await requireTournament(id, tx), tx);
  });
}

/** Declines the Teams still waiting for an answer, and tells their Captains. Returns how many. */
export async function declineUnanswered(
  tournament: repo.TournamentRecord,
  now: Date,
  tx: RepositoryContext,
): Promise<number> {
  const declined = await entriesRepo.declineUnanswered(tournament.id, tx);
  for (const entry of declined) await announceEntry(tournament, entry, "tournament.entry_declined", now, tx);
  return declined.length;
}

/** Once entries have closed, nobody waits for an answer any more, and a Player who hosts is told what comes next. */
export function closeEntries(id: string): Promise<{ declinedCount: number }> {
  return withLockedTournament(id, async (tournament, tx) => {
    const now = new Date();
    if (tournament.status !== "OPEN" || now < tournament.closesAt) return { declinedCount: 0 };
    const teams = (await entriesRepo.findAcceptedTeamIds(id, tx)).length;
    const deadline = drawDeadline(tournament);
    if (now < deadline) await announceEntriesClosed(tournament, { teams, deadline }, tx);
    return { declinedCount: await declineUnanswered(tournament, now, tx) };
  });
}

/** Makes the draw the Host didn't make in time, or cancels a tournament that can't be played. */
export async function drawOverdueTournament(id: string): Promise<{ outcome: "drawn" | "cancelled" | null }> {
  let scheduled: matchesService.NewMatch[] = [];
  const outcome = await withLockedTournament(id, async (tournament, tx) => {
    if (tournament.status !== "OPEN" || new Date() < drawDeadline(tournament)) return null;
    const { activeTeamIds } = await lockTeamsAndPitches(
      await entriesRepo.findAcceptedTeamIds(id, tx),
      tournament,
      tx,
    );
    const now = new Date();
    const tooFew = activeTeamIds.size < TOURNAMENT_MIN_TEAMS[tournament.places as TournamentPlaces];
    if (tooFew || tournament.matches.some((match) => match.startAt <= now)) {
      const cancellationReason = tooFew ? "Too few Teams entered" : "The draw wasn't made before the first match";
      await announceCancellation(tournament, cancellationReason, tx, null);
      await repo.cancelTournament(id, { cancelledAt: now, cancellationReason, cancelledByUserId: null }, tx);
      return "cancelled";
    }
    scheduled = await makeDraw(tournament, now, tx);
    return "drawn";
  });
  await matchesService.queueMatchJobs(scheduled);
  if (outcome) logTransition(undefined, await requireTournament(id), outcome === "drawn" ? "draw" : "cancel");
  return { outcome };
}

/**
 * An archived Team withdraws from its tournaments. Archiving locks the Team, and tournaments lock
 * themselves before their Teams (ADR 0011), so it follows as a job of its own.
 */
export async function queueWithdrawals(teamIds: string[]): Promise<void> {
  const now = new Date();
  for (const { teamId } of await entriesRepo.findArchivedEntries(teamIds)) {
    await tryEnqueueLifecycleJob("tournament-withdrawal", teamId, now);
  }
}

export async function withdrawArchivedTeam(teamId: string): Promise<{ withdrawnCount: number }> {
  const entries = await entriesRepo.findArchivedEntries([teamId]);
  for (const { tournamentId } of entries) {
    const scheduled = await withLockedTournament(tournamentId, async (tournament, tx) => {
      if (tournament.status === "OPEN") await entriesRepo.withdrawTeam(tournamentId, teamId, tx);
      const locks = await lockTeamsAndPitches(teamIdsOf(tournament), tournament, tx);
      const cancellation = { cancelledByUserId: null, responsibleTeamId: teamId, reason: "The Team was archived" };
      return updateMatches(tournamentId, locks, cancellation, tx);
    });
    await matchesService.queueMatchJobs(scheduled);
  }
  return { withdrawnCount: entries.length };
}

// ---- Jobs to queue again when the worker starts ----

type Deadlines = Promise<{ resourceId: string; deadline: Date }[]>;

export async function getActiveEntryClosings(): Deadlines {
  const tournaments = await repo.findOpenTournaments();
  return tournaments.map(({ id, closesAt }) => ({ resourceId: id, deadline: closesAt }));
}

export async function getActiveDrawDeadlines(): Deadlines {
  const tournaments = await repo.findOpenTournaments();
  return tournaments.map((tournament) => ({ resourceId: tournament.id, deadline: drawDeadline(tournament) }));
}

export async function getActiveWithdrawals(now: Date = new Date()): Deadlines {
  const teamIds = new Set((await entriesRepo.findArchivedEntries()).map((entry) => entry.teamId));
  return [...teamIds].map((resourceId) => ({ resourceId, deadline: now }));
}
