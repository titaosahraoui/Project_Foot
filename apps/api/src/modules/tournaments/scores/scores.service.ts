import type { ReportTournamentNoShowInput, Shootout, Tournament, TournamentScoreInput } from "@footconnect/shared";
import { logLifecycleTransition } from "../../../lib/observability";
import type { RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as bookingsService from "../../bookings/bookings.service";
import * as matchesService from "../../matches/matches.service";
import { shootoutOf, walkoverScore } from "../knockout";
import { correctedBy, lockTeamsAndPitches, teamIdsOf, updateMatches, type TournamentLocks } from "../pairings";
import {
  findMatchById,
  lockTournamentById,
  updateMatch,
  type TournamentMatchRecord,
  type TournamentRecord,
} from "../tournaments.repository";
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

type ScoreData = Pick<
  TournamentMatchRecord,
  "homeScore" | "awayScore" | "homeShootout" | "awayShootout" | "walkover"
>;

/** A Walkover for the Teams that came. With nobody absent, the match has no score. */
function toWalkoverData({ homeTeamId, awayTeamId }: TournamentMatchRecord, absentTeamIds: string[]): ScoreData {
  const [homeCame, awayCame] = [homeTeamId, awayTeamId].map((teamId) => !absentTeamIds.includes(teamId!));
  const walkover = !homeCame || !awayCame;
  const score = walkover ? walkoverScore(homeCame!, awayCame!) : { homeScore: null, awayScore: null };
  return { ...score, homeShootout: null, awayShootout: null, walkover };
}

interface PlayedMatch {
  tournament: TournamentRecord;
  match: TournamentRecord["matches"][number];
  bookingId: string;
  matchId: string;
}

interface ScoreCommand {
  userId: string;
  tournamentId: string;
  tournamentMatchId: string;
  name: "score" | "no-show";
  input: object;
  key: string;
  now: Date;
}

/**
 * What the Pitch Owner says of a match that has ended. It counts at once, so the Teams it decides
 * go on to the next round. `save` records it on the match, and returns what to queue afterwards.
 */
async function runScoreCommand(
  { userId, tournamentId, tournamentMatchId, name, input, key, now }: ScoreCommand,
  toData: (match: TournamentMatchRecord) => ScoreData,
  save: (played: PlayedMatch, tx: RepositoryContext) => Promise<() => Promise<void>>,
): Promise<Tournament> {
  let queueJobs: (() => Promise<void>) | undefined;
  let scheduled: matchesService.NewMatch[] = [];
  await runTournamentCommand(
    { actorId: userId, tournamentId, name, key, input: { tournamentMatchId, ...input }, now },
    "Tournament",
    async (tournament, tx) => {
      if (tournament.pitchOwnerId !== userId) {
        throw new HttpError(403, "Only the Pitch Owner can enter a score", "FORBIDDEN");
      }
      const match = tournament.matches.find(({ id }) => id === tournamentMatchId);
      if (!match) throw new HttpError(404, "Match not found", "NOT_FOUND");
      const data = toData(match);
      if (match.homeScore !== null) {
        const isSame = (Object.keys(data) as (keyof ScoreData)[]).every((field) => data[field] === match[field]);
        if (isSame) return tournamentId;
        throw new HttpError(409, "This match has a score. A Captain can dispute it, and an Admin corrects it", "CONFLICT");
      }
      const booked = (await bookingsService.getTournamentBookings([match.id], tx)).get(match.id);
      if (!booked) throw new HttpError(409, "This match has no Booking, so it can't have a score", "CONFLICT");

      const locks = await lockTeamsAndPitches(teamIdsOf(tournament), tournament, tx);
      queueJobs = await save({ tournament, match, ...booked }, tx);
      await updateMatch(match.id, data, tx);
      scheduled = await updateMatches(tournamentId, locks, correctedBy(userId), tx);
      // It was played, so its Lineups decide who plays for whom, also when its Teams were known late.
      await matchesService.keepLineupsAtKickOff(booked.matchId, now, tx);
      return tournamentId;
    },
  );
  await queueJobs?.();
  await matchesService.queueMatchJobs(scheduled);
  return toTournament(await requireTournament(tournamentId));
}

/** The Pitch Owner's score. Each Captain can dispute it for 24 hours (ADR 0012). */
export function enterScore(
  userId: string,
  tournamentId: string,
  tournamentMatchId: string,
  input: TournamentScoreInput,
  key: string,
  now: Date = new Date(),
): Promise<Tournament> {
  return runScoreCommand(
    { userId, tournamentId, tournamentMatchId, name: "score", input, key, now },
    (match) => ({ ...toScoreData(match, input), walkover: false }),
    async ({ matchId }, tx) => {
      const disputeBy = await matchesService.enterTournamentScore(matchId, input, userId, now, tx);
      return () => matchesService.queueTournamentScore(matchId, disputeBy);
    },
  );
}

/**
 * One or both Teams didn't come: a Walkover, and a no-show for each Team that stayed away. Its
 * Captain can dispute it for 24 hours. It doesn't count for reliability when the match was moved
 * at short notice, or once the tournament is cancelled.
 */
export function reportNoShow(
  userId: string,
  tournamentId: string,
  tournamentMatchId: string,
  { teamIds }: ReportTournamentNoShowInput,
  key: string,
  now: Date = new Date(),
): Promise<Tournament> {
  const absentTeamIds = [...teamIds].sort();
  return runScoreCommand(
    { userId, tournamentId, tournamentMatchId, name: "no-show", input: { teamIds: absentTeamIds }, key, now },
    (match) => {
      if (absentTeamIds.some((teamId) => teamId !== match.homeTeamId && teamId !== match.awayTeamId)) {
        throw refuse("This Team doesn't play this match");
      }
      return toWalkoverData(match, absentTeamIds);
    },
    async ({ tournament, match, matchId }, tx) => {
      const excused = match.shortNotice || tournament.status === "CANCELLED";
      const noShows = await matchesService.enterTournamentNoShow(matchId, { absentTeamIds, excused }, userId, now, tx);
      return () => bookingsService.queueNoShows(noShows);
    },
  );
}

/** The shootout that counts for a tournament match, if it had one. */
export async function getShootout(tournamentMatchId: string, tx?: RepositoryContext): Promise<Shootout | null> {
  return shootoutOf((await findMatchById(tournamentMatchId, tx))!);
}

/** A Captain's score with its shootout, or none. Refuses what can't be the score of this match. */
export async function checkScore(tournamentMatchId: string, input: TournamentScoreInput, tx: RepositoryContext) {
  return toScoreData((await findMatchById(tournamentMatchId, tx))!, input);
}

/** Locks what a corrected score can change. Call it before anything locks the match. */
export async function lockForCorrection(tournamentMatchId: string, tx: RepositoryContext): Promise<TournamentLocks> {
  const { tournamentId } = (await findMatchById(tournamentMatchId, tx))!;
  await lockTournamentById(tournamentId, tx);
  const tournament = await requireTournament(tournamentId, tx);
  return lockTeamsAndPitches(teamIdsOf(tournament), tournament, tx);
}

/** The caller holds `lockForCorrection`, and queues the jobs of the matches returned once it has committed. */
async function changeScore(
  actorId: string,
  match: TournamentMatchRecord,
  data: ScoreData,
  locks: TournamentLocks,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  await updateMatch(match.id, data, tx);
  const scheduled = await updateMatches(match.tournamentId, locks, correctedBy(actorId), tx);
  if (match.homeScore !== null) {
    logLifecycleTransition({
      actorId,
      transition: "tournament.score_corrected",
      metadata: {
        tournamentId: match.tournamentId,
        tournamentMatchId: match.id,
        matchesRescheduled: scheduled.length,
      },
    });
  }
  return scheduled;
}

/**
 * The score both Captains gave, or an Admin's, which takes the place of the Pitch Owner's: in the
 * table, and in who goes through unless their next match has started.
 */
export async function saveScore(
  actorId: string,
  tournamentMatchId: string,
  input: TournamentScoreInput,
  locks: TournamentLocks,
  tx: RepositoryContext,
): Promise<matchesService.NewMatch[]> {
  const match = (await findMatchById(tournamentMatchId, tx))!;
  const data = { ...toScoreData(match, input, shootoutOf(match)), walkover: false };
  return changeScore(actorId, match, data, locks, tx);
}

/**
 * What an Admin decided about a reported no-show. It counts for the Walkover too. If everyone came
 * after all, the match was played, so its score is still missing and the Captains are asked for it.
 * The caller holds `lockForCorrection`. Returns what to queue once it has committed.
 */
export async function correctNoShow(
  adminId: string,
  tournamentMatchId: string,
  locks: TournamentLocks,
  now: Date,
  tx: RepositoryContext,
): Promise<() => Promise<void>> {
  const match = (await findMatchById(tournamentMatchId, tx))!;
  const { bookingId, matchId } = (await bookingsService.getTournamentBookings([match.id], tx)).get(match.id)!;
  const { teamOutcomes } = (await bookingsService.getBookingOutcomeReport(bookingId, tx))!;
  const absentTeamIds = teamOutcomes!.filter((outcome) => outcome.type !== "COMPLETED").map((outcome) => outcome.teamId);
  if (absentTeamIds.length === 0) await matchesService.askCaptainsForScore(matchId, now, tx);
  const scheduled = await changeScore(adminId, match, toWalkoverData(match, absentTeamIds), locks, tx);
  return async () => {
    await matchesService.queueCaptainScoreDeadline(matchId);
    await matchesService.queueMatchJobs(scheduled);
  };
}
