import type { Shootout, Tournament, TournamentScoreInput } from "@footconnect/shared";
import { logLifecycleTransition } from "../../../lib/observability";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as bookingsService from "../../bookings/bookings.service";
import * as matchesService from "../../matches/matches.service";
import { shootoutOf } from "../knockout";
import { lockTeamsAndPitches, teamIdsOf, updateKnockout, type TournamentLocks } from "../pairings";
import { findMatchById, lockTournamentById, updateMatch, type TournamentMatchRecord } from "../tournaments.repository";
import { requireTournament, runTournamentCommand, toTournament } from "../tournaments.service";

const refuse = (message: string) => new HttpError(422, message, "CONDITIONS_VIOLATION");

/** What to save for a score. Only a knockout match that ended level has a shootout, and it needs one. */
function toScoreData(
  match: TournamentMatchRecord,
  { homeScore, awayScore, shootout: entered }: TournamentScoreInput,
  before: Shootout | null = null,
) {
  const needsShootout = match.stage !== "GROUP" && homeScore === awayScore;
  if (entered && !needsShootout) throw refuse("Only a knockout match that ended level has a shootout");
  const shootout = needsShootout ? (entered ?? before) : null;
  if (needsShootout && !shootout) throw refuse("A knockout match that ended level needs its shootout score");
  return {
    homeScore,
    awayScore,
    homeShootout: shootout?.homeScore ?? null,
    awayShootout: shootout?.awayScore ?? null,
  };
}

interface EnteredScore {
  matchId: string;
  disputeBy: Date;
  scheduled: matchesService.NewMatch[];
}

/**
 * The Pitch Owner's score. It counts at once, so the Teams it decides go on to the next round, and
 * each Captain can dispute it for 24 hours (ADR 0012).
 */
export async function enterScore(
  userId: string,
  tournamentId: string,
  tournamentMatchId: string,
  input: TournamentScoreInput,
  key: string,
  now: Date = new Date(),
): Promise<Tournament> {
  let entered = null as EnteredScore | null;
  await runTournamentCommand(
    { actorId: userId, tournamentId, name: "score", key, input: { tournamentMatchId, ...input }, now },
    "Tournament",
    async (tournament, tx) => {
      if (tournament.pitchOwnerId !== userId) {
        throw new HttpError(403, "Only the Pitch Owner can enter a score", "FORBIDDEN");
      }
      const match = tournament.matches.find(({ id }) => id === tournamentMatchId);
      if (!match) throw new HttpError(404, "Match not found", "NOT_FOUND");
      const score = toScoreData(match, input);
      if (match.homeScore !== null) {
        const isSame = (Object.keys(score) as (keyof typeof score)[]).every((field) => score[field] === match[field]);
        if (isSame) return tournamentId;
        throw new HttpError(409, "This match has a score. A Captain can dispute it, and an Admin corrects it", "CONFLICT");
      }
      const matchId = (await bookingsService.getTournamentBookings([match.id], tx)).get(match.id)?.matchId;
      if (!matchId) throw new HttpError(409, "This match has no Booking, so it can't have a score", "CONFLICT");

      const locks = await lockTeamsAndPitches(teamIdsOf(tournament), tournament, tx);
      const disputeBy = await matchesService.enterTournamentScore(matchId, input, userId, now, tx);
      await updateMatch(match.id, score, tx);
      entered = { matchId, disputeBy, scheduled: await updateKnockout(tournamentId, locks, userId, now, tx) };
      return tournamentId;
    },
  );
  if (entered) {
    await matchesService.queueTournamentScore(entered.matchId, entered.disputeBy);
    await matchesService.queueMatchJobs(entered.scheduled);
  }
  return toTournament(await requireTournament(tournamentId));
}

/** The shootout that counts for a tournament match, if it had one. */
export async function getShootout(tournamentMatchId: string, tx?: RepositoryContext): Promise<Shootout | null> {
  return shootoutOf((await findMatchById(tournamentMatchId, tx))!);
}

/** Locks what a corrected score can change. Call it before anything locks the match. */
export async function lockForCorrection(tournamentMatchId: string, tx: RepositoryContext): Promise<TournamentLocks> {
  const { tournamentId } = (await findMatchById(tournamentMatchId, tx))!;
  await lockTournamentById(tournamentId, tx);
  const tournament = await requireTournament(tournamentId, tx);
  return lockTeamsAndPitches(teamIdsOf(tournament), tournament, tx);
}

/**
 * An Admin's score takes the place of the Pitch Owner's: in the table, and in who goes through
 * unless their next match has started. The caller holds `lockForCorrection`, and queues the jobs of
 * the matches returned once it has committed.
 */
export async function correctScore(
  adminId: string,
  tournamentMatchId: string,
  input: TournamentScoreInput,
  locks: TournamentLocks,
  now: Date,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  const match = (await findMatchById(tournamentMatchId, tx))!;
  await updateMatch(match.id, toScoreData(match, input, shootoutOf(match)), tx);
  const scheduled = await updateKnockout(match.tournamentId, locks, adminId, now, tx);
  logLifecycleTransition({
    actorId: adminId,
    transition: "tournament.score_corrected",
    metadata: { tournamentId: match.tournamentId, tournamentMatchId, matchesRescheduled: scheduled.length },
  });
  return scheduled;
}
