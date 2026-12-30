import type { ScheduledMatchSummary, Shootout, Tournament, TournamentScoreInput } from "@footconnect/shared";
import { logLifecycleTransition } from "../../../lib/observability";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as bookingsService from "../../bookings/bookings.service";
import * as matchesService from "../../matches/matches.service";
import { lockTeamsAndPitches, updateKnockout } from "../pairings";
import {
  findMatchById,
  lockTournamentById,
  updateMatch,
  type TournamentMatchRecord,
  type TournamentRecord,
} from "../tournaments.repository";
import { requireTournament, runTournamentCommand, toTournament } from "../tournaments.service";

const refuse = (message: string) => new HttpError(422, message, "CONDITIONS_VIOLATION");

const shootoutOf = ({ homeShootout, awayShootout }: TournamentMatchRecord): Shootout | null =>
  homeShootout === null || awayShootout === null ? null : { homeScore: homeShootout, awayScore: awayShootout };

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

const teamIdsOf = ({ matches }: TournamentRecord) => [
  ...new Set(matches.flatMap(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId]).filter((id) => id !== null)),
];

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
  let entered: { matchId: string; disputeBy: Date; scheduled: ScheduledMatchSummary[] } | null = null;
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

      const activeTeamIds = await lockTeamsAndPitches(teamIdsOf(tournament), tournament, tx);
      const disputeBy = await matchesService.enterTournamentScore(matchId, input, userId, now, tx);
      await updateMatch(match.id, score, tx);
      entered = { matchId, disputeBy, scheduled: await updateKnockout(tournamentId, activeTeamIds, now, tx) };
      return tournamentId;
    },
  );
  if (entered) await queueJobs(entered);
  return toTournament(await requireTournament(tournamentId));
}

async function queueJobs({ matchId, disputeBy, scheduled }: {
  matchId: string;
  disputeBy: Date;
  scheduled: ScheduledMatchSummary[];
}): Promise<void> {
  await matchesService.queueTournamentScore(matchId, disputeBy);
  await matchesService.queueMatchJobs(scheduled);
}

/** The shootout that counts for a tournament match, if it had one. */
export async function getShootout(tournamentMatchId: string, tx?: RepositoryContext): Promise<Shootout | null> {
  return shootoutOf((await findMatchById(tournamentMatchId, tx))!);
}

/** Locks what a corrected score can change. Call it before anything locks the match. */
export async function lockForCorrection(tournamentMatchId: string, tx: RepositoryContext): Promise<Set<string>> {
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
  activeTeamIds: Set<string>,
  now: Date,
  tx: RepositoryContext,
): Promise<ScheduledMatchSummary[]> {
  const match = (await findMatchById(tournamentMatchId, tx))!;
  await updateMatch(match.id, toScoreData(match, input, shootoutOf(match)), tx);
  const scheduled = await updateKnockout(match.tournamentId, activeTeamIds, now, tx);
  logLifecycleTransition({
    actorId: adminId,
    transition: "tournament.score_corrected",
    metadata: { tournamentId: match.tournamentId, tournamentMatchId, matchesRescheduled: scheduled.length },
  });
  return scheduled;
}
