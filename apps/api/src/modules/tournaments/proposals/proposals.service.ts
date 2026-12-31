import {
  hasEveryMatchOnce,
  TOURNAMENT_ENTRIES_CLOSE_HOURS,
  TOURNAMENT_OFFER_HOURS,
  TOURNAMENT_PROPOSAL_HOURS,
  TOURNAMENT_PROPOSAL_NOTICE_DAYS,
  type ConfirmTournamentOfferInput,
  type DeclineTournamentProposalInput,
  type OfferTournamentPayload,
  type ProposeTournamentInput,
  type RefuseTournamentProposalInput,
  type TournamentHosting,
  type TournamentPlaces,
  type TournamentProposal,
} from "@footconnect/shared";
import { addDays, dayOf } from "../../../lib/algiers-day";
import { runOnce } from "../../../lib/idempotency";
import { logLifecycleTransition } from "../../../lib/observability";
import { tryEnqueueLifecycleJob } from "../../../lib/queue";
import { isReminderDue, pendingReminders, REMINDER_HOURS, reminderTime, type DueAction } from "../../../lib/reminders";
import { withTransaction, type RepositoryContext } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as notificationsService from "../../notifications/notifications.service";
import * as pitchesService from "../../pitches/pitches.service";
import * as teamsService from "../../teams/teams.service";
import * as usersService from "../../users/users.service";
import { addMinutes } from "../schedule";
import { queueTournamentDeadlines } from "../tournament-deadlines";
import { announceOpening, announceProposal, proposalKey } from "../tournament-messages";
import { lockTournamentById } from "../tournaments.repository";
import {
  assertAfterEntriesClose,
  assertClosesLater,
  assertFree,
  assertOwner,
  assertPlayable,
  checkAgainstCalendar,
  cityOf,
  earliestStart,
  matchesAt,
  pitchIdsOf,
} from "../tournaments.service";
import * as repo from "./proposals.repository";

/** A Player's tournament, until entries open: their proposal, and the Pitch Owner's offer (Spec 27). */

const refuse = (message: string) => new HttpError(422, message, "CONDITIONS_VIOLATION");
const conflict = (message: string) => new HttpError(409, message, "CONFLICT");

const toDay = (date: Date) => date.toISOString().slice(0, 10);
const toPitch = ({ id, name, address }: { id: string; name: string; address: string }) => ({ id, name, address });

/** What it is now, also when the job that expires it is late. */
function statusOf({ status, respondBy }: repo.ProposalRecord, now: Date): TournamentProposal["status"] {
  if (status === "PROPOSED" || status === "OFFERED") return respondBy! > now ? status : "EXPIRED";
  if (status === "DECLINED" || status === "REFUSED" || status === "EXPIRED") return status;
  return "CONFIRMED";
}

async function toProposals(records: repo.ProposalRecord[], now: Date): Promise<TournamentProposal[]> {
  const teams = await teamsService.getTeamsBatch([...new Set(records.map((record) => record.hostTeamId))]);
  return Promise.all(
    records.map(async (record) => {
      const status = statusOf(record, now);
      const offered = status === "OFFERED" ? record.matches : [];
      const [host, pitch, ...pitches] = await Promise.all([
        usersService.getProfile(record.hostId),
        pitchesService.getPitch(record.proposedPitchId),
        ...[...new Set(offered.map((match) => match.pitchId))].map((id) => pitchesService.getPitch(id)),
      ]);
      const { id: teamId, name: teamName, logoUrl, reliability } = teams.get(record.hostTeamId)!;
      return {
        id: record.id,
        hostId: record.hostId,
        pitchOwnerId: record.pitchOwnerId,
        name: record.name,
        format: record.format,
        places: record.places as TournamentPlaces,
        firstDay: toDay(record.firstDay),
        lastDay: toDay(record.lastDay),
        weekdays: record.weekdays,
        city: record.city,
        status,
        respondBy: status === "PROPOSED" || status === "OFFERED" ? record.respondBy!.toISOString() : null,
        host: { displayName: host.displayName },
        team: { id: teamId, name: teamName, logoUrl, reliability: reliability! },
        pitch: toPitch(pitch),
        message: record.message,
        declineReason: status === "DECLINED" ? record.cancellationReason : null,
        offer:
          status === "OFFERED"
            ? {
                durationMinutes: record.durationMinutes!,
                priceAmountMinor: record.priceAmountMinor!,
                currency: record.currency as "DZD",
                matches: offered.map(({ number, stage, group, home, away, pitchId, startAt, endAt }) => ({
                  number,
                  stage,
                  group,
                  home,
                  away,
                  pitchId,
                  startAt: startAt.toISOString(),
                  endAt: endAt.toISOString(),
                })),
                pitches: pitches.map(toPitch),
              }
            : null,
        createdAt: record.createdAt.toISOString(),
      };
    }),
  );
}

async function requireProposal(id: string, tx?: RepositoryContext): Promise<repo.ProposalRecord> {
  const record = await repo.findProposalById(id, tx);
  if (!record) throw new HttpError(404, "Proposal not found", "NOT_FOUND");
  return record;
}

/** What one of the two has to do by `respondBy`. */
function answerDue({ status, respondBy }: repo.ProposalRecord): DueAction {
  const hours = status === "OFFERED" ? TOURNAMENT_OFFER_HOURS : TOURNAMENT_PROPOSAL_HOURS;
  return {
    from: addMinutes(respondBy!, -hours * 60),
    deadline: respondBy!,
    hoursBefore: REMINDER_HOURS.answerTournamentProposal,
  };
}

/** Once a command has committed: logs what it did, queues what comes next, and returns the proposal. */
async function report(
  id: string,
  command: { actorId: string; name: string } | null,
  now: Date,
): Promise<TournamentProposal> {
  const record = await requireProposal(id);
  if (command) {
    logLifecycleTransition({
      actorId: command.actorId,
      transition: `tournament.${command.name}`,
      nextState: record.status,
      metadata: { tournamentId: id },
    });
  }
  if (record.respondBy) {
    await Promise.all([
      tryEnqueueLifecycleJob("tournament-answer-deadline", id, record.respondBy),
      tryEnqueueLifecycleJob("tournament-answer-reminder", id, reminderTime(answerDue(record))!),
    ]);
  }
  if (record.status === "OPEN") await queueTournamentDeadlines({ id, closesAt: record.closesAt! });
  const [proposal] = await toProposals([record], now);
  return proposal!;
}

/** Whether a Player can propose a tournament, and why not, before they fill in a form. */
export async function getHosting(userId: string, now: Date = new Date()): Promise<TournamentHosting> {
  const [teams, current] = await Promise.all([
    teamsService.getMyTeams(userId),
    repo.findCurrentTournamentOf(userId, now),
  ]);
  const led = teams.filter(
    ({ status, members }) =>
      status === "ACTIVE" && members.some((member) => member.userId === userId && member.teamRole === "CAPTAIN"),
  );
  const ready = led.filter((team) => team.competitive.matchesPlayed > 0);
  return {
    teams: ready.map(({ id, name }) => ({ id, name })),
    refusal: current ? "ALREADY_HOSTING" : led.length === 0 ? "NOT_A_CAPTAIN" : ready.length === 0 ? "NO_VERIFIED_RESULT" : null,
    current: current && {
      id: current.id,
      name: current.name,
      status: current.status as NonNullable<TournamentHosting["current"]>["status"],
      respondBy: current.respondBy?.toISOString() ?? null,
    },
  };
}

/** Asks the owner of the Pitch, who has 3 days to answer. Holds no time until they make an offer. */
export async function proposeTournament(
  userId: string,
  input: ProposeTournamentInput,
  key: string,
): Promise<TournamentProposal> {
  const { teamId, pitchId, message, firstDay, lastDay, ...terms } = input;
  await teamsService.assertActiveCaptain(teamId, userId);
  const [team, pitch] = await Promise.all([teamsService.getTeam(teamId), pitchesService.getPitch(pitchId)]);
  const { id, isNew, now } = await withTransaction(async (tx) => {
    // Their other commands wait here, and so does deleting their account.
    if (!(await usersService.lockUser(userId, tx))) throw new HttpError(401, "User no longer exists");
    const now = new Date();
    const propose = async () => {
      if (team.competitive.matchesPlayed === 0) {
        throw refuse("Your Team needs a Verified Result before you can host a tournament");
      }
      const current = await repo.findCurrentTournamentOf(userId, now, tx);
      if (current) throw conflict(`You already host ${current.name}`);
      if (!pitch.isActive) throw refuse("This Pitch isn't active");
      if (!pitch.gameOptions.some((option) => option.isActive && option.format === input.format)) {
        throw refuse("This Pitch has no Game Option in this Format");
      }
      if (firstDay < addDays(dayOf(now), TOURNAMENT_PROPOSAL_NOTICE_DAYS)) {
        throw refuse(`The first day must be at least ${TOURNAMENT_PROPOSAL_NOTICE_DAYS} days away`);
      }
      const respondBy = addMinutes(now, TOURNAMENT_PROPOSAL_HOURS * 60);
      const id = await repo.createProposal(
        {
          ...terms,
          hostId: userId,
          hostTeamId: teamId,
          pitchOwnerId: pitch.ownerId,
          proposedPitchId: pitchId,
          city: cityOf([pitch]),
          firstDay: new Date(firstDay),
          lastDay: new Date(lastDay),
          message: message || null,
          status: "PROPOSED",
          respondBy,
        },
        tx,
      );
      await announceProposal(
        { id, name: terms.name },
        pitch.ownerId,
        {
          eventType: "tournament.proposed",
          teamName: team.name,
          pitchName: pitch.name,
          places: terms.places,
          deadline: respondBy.toISOString(),
        },
        now,
        tx,
      );
      return id;
    };
    const result = await runOnce(
      { actorId: userId, scope: "tournaments.propose", key, input, resourceType: "Tournament", responseStatus: 201, now },
      propose,
      tx,
    );
    return { ...result, now };
  });
  return report(id, isNew ? { actorId: userId, name: "propose" } : null, now);
}

/** For the Host and the Pitch Owner, and nobody else. */
export async function getProposal(userId: string, id: string, now: Date = new Date()): Promise<TournamentProposal> {
  const record = await requireProposal(id);
  if (record.hostId !== userId && record.pitchOwnerId !== userId) {
    throw new HttpError(403, "Only the Player who proposed it and the Pitch Owner can see a proposal", "FORBIDDEN");
  }
  const [proposal] = await toProposals([record], now);
  return proposal!;
}

/** What still waits for an answer, the most urgent first. */
export async function listProposals(ownerId: string, now: Date = new Date()): Promise<TournamentProposal[]> {
  return toProposals(await repo.findWaitingProposals(ownerId, now), now);
}

interface ProposalCommand {
  actorId: string;
  id: string;
  name: "decline-proposal" | "offer" | "withdraw-offer" | "refuse" | "confirm";
  key: string;
  /** What else the request asked for. The same key can't ask for something different. */
  input?: object;
}

/**
 * Runs it once per key, and returns the proposal as it is now. It takes the Host's lock like a new
 * proposal does, so one that comes just in time and the Host's next one follow each other.
 */
async function runProposalCommand(
  { actorId, id, name, key, input }: ProposalCommand,
  work: (proposal: repo.ProposalRecord, now: Date, tx: RepositoryContext) => Promise<void>,
): Promise<TournamentProposal> {
  const { isNew, now } = await withTransaction(async (tx) => {
    const { hostId } = await requireProposal(id, tx);
    await usersService.lockUser(hostId, tx);
    await lockTournamentById(id, tx);
    const proposal = await requireProposal(id, tx);
    // The deadline can pass while waiting for the locks. Later than the answer before, whatever the
    // clock says, so that two offers never have the same deadline.
    const now = new Date(Math.max(Date.now(), proposal.respondBy ? answerDue(proposal).from.getTime() + 1 : 0));
    const result = await runOnce(
      {
        actorId,
        scope: `tournaments.${name}`,
        key,
        input: { id, ...input },
        resourceType: "Tournament",
        responseStatus: 200,
        now,
      },
      async () => {
        await work(proposal, now, tx);
        return id;
      },
      tx,
    );
    return { ...result, now };
  });
  return report(id, isNew ? { actorId, name } : null, now);
}

function assertPitchOwner({ pitchOwnerId }: repo.ProposalRecord, userId: string): void {
  if (pitchOwnerId !== userId) {
    throw new HttpError(403, "Only the Pitch Owner it was sent to can answer a proposal", "FORBIDDEN");
  }
}

/** Why a command that needs the proposal in another state is refused. */
const REFUSAL: Readonly<Record<TournamentProposal["status"], string>> = {
  PROPOSED: "The Pitch Owner withdrew this offer",
  OFFERED: "The offer is waiting for the Host's answer",
  DECLINED: "The Pitch Owner declined this proposal",
  REFUSED: "The Host doesn't want this tournament any more",
  EXPIRED: "The time to answer has passed",
  CONFIRMED: "This tournament is open already",
};

function assertStatus(proposal: repo.ProposalRecord, expected: "PROPOSED" | "OFFERED", now: Date): void {
  const status = statusOf(proposal, now);
  if (status !== expected) throw conflict(REFUSAL[status]);
}

/** Refuses the Host's answer to an offer they haven't seen. */
function assertSeen({ status, respondBy }: repo.ProposalRecord, seen: { respondBy: string }): void {
  if (respondBy!.getTime() === Date.parse(seen.respondBy)) return;
  throw conflict(status === "OFFERED" ? "The Pitch Owner made a new offer. Look at it first" : REFUSAL.PROPOSED);
}

export function declineProposal(
  userId: string,
  id: string,
  input: DeclineTournamentProposalInput,
  key: string,
): Promise<TournamentProposal> {
  return runProposalCommand(
    { actorId: userId, id, name: "decline-proposal", key, input },
    async (proposal, now, tx) => {
      assertPitchOwner(proposal, userId);
      if (proposal.status === "DECLINED") return;
      assertStatus(proposal, "PROPOSED", now);
      const { reason } = input;
      await repo.updateProposal(id, { status: "DECLINED", cancellationReason: reason, respondBy: null }, tx);
      await announceProposal(proposal, proposal.hostId, { eventType: "tournament.proposal_declined", reason }, now, tx);
    },
  );
}

const DAYS_BEFORE_FIRST_MATCH = (TOURNAMENT_OFFER_HOURS + TOURNAMENT_ENTRIES_CLOSE_HOURS) / 24;

/** Offers a time for every match and one Price for all of them. It holds the times until the Host has answered. */
export function offerTournament(
  userId: string,
  id: string,
  input: OfferTournamentPayload,
  key: string,
): Promise<TournamentProposal> {
  return runProposalCommand(
    { actorId: userId, id, name: "offer", key, input },
    async (proposal, now, tx) => {
      assertPitchOwner(proposal, userId);
      assertStatus(proposal, "PROPOSED", now);
      const { durationMinutes, priceAmountMinor, matches, acceptWarnings } = input;
      const places = proposal.places as TournamentPlaces;
      if (!hasEveryMatchOnce({ places, matches })) {
        throw new HttpError(400, "Give every match one time", "VALIDATION_ERROR");
      }
      const scheduled = matchesAt({ places, durationMinutes, matches });
      const respondBy = addMinutes(now, TOURNAMENT_OFFER_HOURS * 60);
      if (scheduled.some((match) => match.startAt < earliestStart(respondBy))) {
        throw refuse(
          `The first match must be at least ${DAYS_BEFORE_FIRST_MATCH} days away: the Host has ${TOURNAMENT_OFFER_HOURS} hours to answer, and entries close ${TOURNAMENT_ENTRIES_CLOSE_HOURS} hours before it`,
        );
      }
      assertPlayable(scheduled);

      // Before anything reads their calendars (ADR 0011).
      const pitches = await pitchesService.lockPitches(pitchIdsOf(scheduled), tx);
      assertOwner(pitches, userId);
      if (cityOf(pitches) !== proposal.city) throw refuse("Choose Pitches in the City the Host asked for");
      assertFree(await checkAgainstCalendar(pitches, scheduled, { tx }), acceptWarnings);
      await repo.updateProposal(
        id,
        {
          status: "OFFERED",
          respondBy,
          durationMinutes,
          priceAmountMinor,
          matches: { createMany: { data: scheduled } },
        },
        tx,
      );
      const price = { amountMinor: priceAmountMinor, currency: proposal.currency as "DZD" };
      const deadline = respondBy.toISOString();
      await announceProposal(proposal, proposal.hostId, { eventType: "tournament.offered", price, deadline }, now, tx);
    },
  );
}

/** The message about what the proposal is now doesn't go out any more, if it hasn't yet. */
const takeBackMessage = (proposal: repo.ProposalRecord, now: Date, tx: RepositoryContext) => {
  const event = proposal.status === "OFFERED" ? "tournament.offered" : "tournament.proposed";
  return notificationsService.withdrawOutboxEvents([proposalKey(event, proposal.id, answerDue(proposal).from)], now, tx);
};

/** Frees its times, and gives the Pitch Owner all of their time to make another one. */
export function withdrawOffer(
  userId: string,
  id: string,
  key: string,
): Promise<TournamentProposal> {
  return runProposalCommand(
    { actorId: userId, id, name: "withdraw-offer", key },
    async (proposal, now, tx) => {
      assertPitchOwner(proposal, userId);
      if (statusOf(proposal, now) === "PROPOSED") return;
      assertStatus(proposal, "OFFERED", now);
      await takeBackMessage(proposal, now, tx);
      await repo.updateProposal(
        id,
        {
          status: "PROPOSED",
          respondBy: addMinutes(now, TOURNAMENT_PROPOSAL_HOURS * 60),
          durationMinutes: null,
          priceAmountMinor: null,
          matches: { deleteMany: {} },
        },
        tx,
      );
    },
  );
}

function assertHost({ hostId }: repo.ProposalRecord, userId: string): void {
  if (hostId !== userId) {
    throw new HttpError(403, "Only the Player who proposed it can answer the offer", "FORBIDDEN");
  }
}

/** Nothing holds its times any more. */
const end = (id: string, status: "REFUSED" | "EXPIRED", tx: RepositoryContext) =>
  repo.updateProposal(id, { status, respondBy: null, matches: { deleteMany: {} } }, tx);

/** The Host doesn't want it any more. A proposal taken back only leaves the Pitch Owner's list. */
async function endByHost(proposal: repo.ProposalRecord, now: Date, tx: RepositoryContext): Promise<void> {
  await end(proposal.id, "REFUSED", tx);
  if (proposal.status !== "OFFERED") return takeBackMessage(proposal, now, tx);
  await announceProposal(proposal, proposal.pitchOwnerId, { eventType: "tournament.offer_refused" }, now, tx);
}

/** The Host's account is being deleted. The caller holds the locks of their tournaments. */
export async function endProposalsOfHost(hostId: string, now: Date, tx: RepositoryContext): Promise<void> {
  for (const proposal of await repo.findUnansweredOfHost(hostId, tx)) await endByHost(proposal, now, tx);
}

/** The Host refuses the offer, or takes the proposal back before there is one. */
export function refuseProposal(
  userId: string,
  id: string,
  input: RefuseTournamentProposalInput,
  key: string,
): Promise<TournamentProposal> {
  return runProposalCommand(
    { actorId: userId, id, name: "refuse", key, input },
    async (proposal, now, tx) => {
      assertHost(proposal, userId);
      if (proposal.status === "REFUSED") return;
      const status = statusOf(proposal, now);
      if (status !== "PROPOSED" && status !== "OFFERED") throw conflict(REFUSAL[status]);
      assertSeen(proposal, input);
      await endByHost(proposal, now, tx);
    },
  );
}

/** The Host takes the offer, says what entering costs and wins, and entries open. Confirming again changes nothing. */
export function confirmOffer(
  userId: string,
  id: string,
  input: ConfirmTournamentOfferInput,
  key: string,
): Promise<TournamentProposal> {
  return runProposalCommand(
    { actorId: userId, id, name: "confirm", key, input },
    async (proposal, now, tx) => {
      assertHost(proposal, userId);
      if (statusOf(proposal, now) === "CONFIRMED") return;
      assertStatus(proposal, "OFFERED", now);
      assertSeen(proposal, input);
      const closesAt = new Date(input.closesAt);
      assertClosesLater(closesAt, now);
      assertAfterEntriesClose(proposal.matches, closesAt);
      const { entryFeeAmountMinor, prize, note } = input;
      await repo.updateProposal(
        id,
        { status: "OPEN", respondBy: null, entryFeeAmountMinor, prize, note: note || null, closesAt },
        tx,
      );
      await announceOpening(id, tx);
      await announceProposal(proposal, proposal.pitchOwnerId, { eventType: "tournament.offer_confirmed" }, now, tx);
    },
  );
}

/** Ends what nobody answered in time. It goes by the real time: a late job does the same, and a second one nothing. */
export function expireProposal(id: string): Promise<{ expired: boolean }> {
  return withTransaction(async (tx) => {
    await lockTournamentById(id, tx);
    const now = new Date();
    const proposal = await requireProposal(id, tx);
    if (!proposal.respondBy || proposal.respondBy > now) return { expired: false };
    await end(id, "EXPIRED", tx);
    // Whoever was waiting for the answer.
    if (proposal.status === "PROPOSED") {
      await announceProposal(proposal, proposal.hostId, { eventType: "tournament.proposal_expired" }, now, tx);
    } else {
      await announceProposal(proposal, proposal.pitchOwnerId, { eventType: "tournament.offer_expired" }, now, tx);
    }
    return { expired: true };
  });
}

/** Reminds whoever has to answer, if they still do. */
export function sendAnswerReminder(id: string, clock: () => Date): Promise<{ sent: boolean }> {
  return withTransaction(async (tx) => {
    await lockTournamentById(id, tx);
    const now = clock(); // the deadline can pass while waiting for the lock
    const proposal = await requireProposal(id, tx);
    if (!proposal.respondBy || !isReminderDue(answerDue(proposal), now)) return { sent: false };
    const isOffer = proposal.status === "OFFERED";
    const sent = await notificationsService.sendReminder(
      `tournament:answer-reminder:${id}:${proposal.respondBy.getTime()}`,
      {
        eventType: isOffer ? "tournament.offer_reminder" : "tournament.proposal_reminder",
        recipientUserId: isOffer ? proposal.hostId : proposal.pitchOwnerId,
        deadline: proposal.respondBy.toISOString(),
        tournamentId: id,
        tournamentName: proposal.name,
      },
      now,
      tx,
    );
    return { sent };
  });
}

// ---- Jobs to queue again when the worker starts ----

export async function getActiveAnswerDeadlines(): Promise<{ resourceId: string; deadline: Date }[]> {
  return (await repo.findUnanswered()).map(({ id, respondBy }) => ({ resourceId: id, deadline: respondBy! }));
}

export async function getActiveAnswerReminders(now: Date): Promise<{ resourceId: string; deadline: Date }[]> {
  const proposals = await repo.findUnanswered();
  return pendingReminders(proposals.map((proposal) => ({ resourceId: proposal.id, ...answerDue(proposal) })), now);
}
