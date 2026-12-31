import type {
  City,
  CreateTeamInput,
  FormatCode,
  Invitation,
  InviteInput,
  MatchFormat,
  PlayerCard,
  PlayerPosition,
  PlayerRatingSummary,
  SetTeamLineupInput,
  TeamDetail,
  TeamLineup,
  TeamCompetitiveSummary,
  TeamReliabilitySummary,
  TeamStatus,
  TransferCaptainInput,
  UpdateTeamInput,
} from "@footconnect/shared";
import { HttpError } from "../../middleware/error-handler";
import { withTransaction, type RepositoryContext } from "../../lib/transaction";
import { assertCitiesOpen } from "../cities/cities.service";
import * as ratingsService from "../ratings/ratings.service";
import * as bookingsService from "../bookings/bookings.service";
import { SUPPORTED_FORMATIONS, validateLineup } from "./lineup-rules";
import * as matchesService from "../matches/matches.service";
import * as notificationsService from "../notifications/notifications.service";
import * as tournamentsService from "../tournaments/tournaments.service";
import { findPlayerByCode, getDeletedUserIds } from "../users/users.service";
import { strength } from "./strength";
import { replaceLiveLink } from "./team-link/new-link";
import * as repo from "./teams.repository";
import type {
  InvitationWithRefs,
  TeamLineupWithSlots,
  TeamWithMembers,
} from "./teams.repository";

interface PlayerStats {
  appearances: Map<string, number>;
  ratings: Map<string, PlayerRatingSummary>;
}

function toPlayerCard(m: TeamWithMembers["members"][number], stats: PlayerStats): PlayerCard {
  return {
    userId: m.user.id,
    displayName: m.user.displayName,
    avatarUrl: m.user.avatarUrl,
    primaryPosition: m.user.position,
    teamRole: m.role,
    role: m.role,
    joinedAt: m.joinedAt.toISOString(),
    verifiedAppearances: stats.appearances.get(m.userId) ?? 0,
    playerRating: stats.ratings.get(m.userId),
    cardTheme: "FOOTCONNECT_BASE",
  };
}

function toTeamDetail(
  t: TeamWithMembers,
  rating: TeamCompetitiveSummary,
  reliability: TeamReliabilitySummary | null,
  stats: PlayerStats,
): TeamDetail {
  return {
    id: t.id,
    name: t.name,
    logoUrl: t.logoUrl,
    lat: t.lat,
    lng: t.lng,
    city: t.city,
    status: t.status,
    competitive: rating,
    memberCount: t.members.length,
    createdAt: t.createdAt.toISOString(),
    members: t.members.map(m => toPlayerCard(m, stats)),
    skillRating: rating.rating,
    wins: rating.wins,
    losses: rating.losses,
    reliability: reliability ?? null,
  };
}

/** Every member's numbers, in one read of each kind however many Teams there are. */
async function getPlayerStats(teams: TeamWithMembers[], tx?: RepositoryContext): Promise<PlayerStats> {
  const userIds = [...new Set(teams.flatMap(team => team.members.map(member => member.userId)))];
  const [appearances, ratings] = await Promise.all([
    matchesService.getVerifiedAppearancesBatch(userIds, tx),
    ratingsService.getPlayerRatingSummaries(userIds, tx),
  ]);
  return { appearances, ratings };
}

async function toTeamDetailWithStats(
  team: TeamWithMembers,
  rating: TeamCompetitiveSummary,
  reliability: TeamReliabilitySummary | null,
  tx?: RepositoryContext,
): Promise<TeamDetail> {
  return toTeamDetail(team, rating, reliability, await getPlayerStats([team], tx));
}

function toTeamLineup(l: TeamLineupWithSlots): TeamLineup {
  return {
    id: l.id,
    teamId: l.teamId,
    format: l.format as FormatCode,
    formationCode: l.formationCode,
    updatedById: l.updatedById,
    updatedAt: l.updatedAt.toISOString(),
    slots: l.slots.map((s) => ({
      userId: s.userId,
      positionCode: s.positionCode,
      sortOrder: s.sortOrder,
    })),
  };
}

function toInvitation(i: InvitationWithRefs): Invitation {
  return {
    id: i.id,
    status: i.status,
    createdAt: i.createdAt.toISOString(),
    team: { id: i.team.id, name: i.team.name, logoUrl: i.team.logoUrl },
    inviter: { displayName: i.inviter.displayName },
  };
}

export async function assertActiveCaptain(
  teamId: string,
  userId: string,
  allowArchived = false,
  tx?: RepositoryContext,
): Promise<TeamWithMembers> {
  const team = await repo.findTeamById(teamId, tx);
  if (!team) {
    throw new HttpError(404, "Team not found");
  }
  if (!allowArchived && team.status === "ARCHIVED") {
    throw new HttpError(409, "Team is archived and cannot be modified");
  }
  const membership = team.members.find((m) => m.userId === userId);
  if (!membership || membership.role !== "CAPTAIN") {
    throw new HttpError(403, "Only the team captain can do that");
  }
  return team;
}

export async function isTeamCaptain(
  teamId: string,
  userId: string,
  tx?: RepositoryContext,
): Promise<boolean> {
  const membership = await repo.findMembership(teamId, userId, tx);
  return Boolean(
    membership && membership.role === "CAPTAIN" && membership.status === "ACTIVE",
  );
}

export async function isActiveTeamMember(
  teamId: string,
  userId: string,
  tx?: RepositoryContext,
): Promise<boolean> {
  const membership = await repo.findMembership(teamId, userId, tx);
  return membership?.status === "ACTIVE";
}

function captainIdOf(team: repo.TeamWithMembers): string {
  const captain = team.members.find(
    (m) => m.role === "CAPTAIN" && m.status === "ACTIVE",
  );
  if (!captain) {
    throw new HttpError(404, "Active captain not found for team", "NOT_FOUND");
  }
  return captain.userId;
}

export async function getActiveCaptainId(
  teamId: string,
  tx?: RepositoryContext,
): Promise<string> {
  const team = await repo.findTeamById(teamId, tx);
  if (!team) {
    throw new HttpError(404, "Team not found", "NOT_FOUND");
  }
  return captainIdOf(team);
}

/** The Captain of each of these Teams. */
export async function getActiveCaptainIds(teamIds: string[], tx: RepositoryContext): Promise<Map<string, string>> {
  return new Map((await repo.findTeamsByIds(teamIds, tx)).map((team) => [team.id, captainIdOf(team)]));
}

export async function createTeam(userId: string, input: CreateTeamInput): Promise<TeamDetail> {
  if (input.city) assertCitiesOpen([input.city]);
  return withTransaction(async (tx) => {
    const team = await repo.createTeamWithCaptain(userId, input, tx);
    const rating = await ratingsService.createInitialTeamRating(team.id, tx);
    const reliability = await bookingsService.getTeamReliabilitySummary(team.id, tx);
    return toTeamDetailWithStats(team, rating, reliability, tx);
  });
}

export async function getTeam(teamId: string): Promise<TeamDetail> {
  const team = await repo.findTeamById(teamId);
  if (!team) throw new HttpError(404, "Team not found");
  const [rating, reliability] = await Promise.all([
    ratingsService.getTeamRating(teamId),
    bookingsService.getTeamReliabilitySummary(teamId),
  ]);
  return toTeamDetailWithStats(team, rating, reliability);
}

export async function getTeamsBatch(teamIds: string[]): Promise<Map<string, TeamDetail>> {
  if (teamIds.length === 0) return new Map();
  const [teams, ratings, reliabilities] = await Promise.all([
    repo.findTeamsByIds(teamIds),
    ratingsService.getTeamRatingsBatch(teamIds),
    bookingsService.getTeamReliabilityBatch(teamIds),
  ]);
  const stats = await getPlayerStats(teams);
  const map = new Map<string, TeamDetail>();
  for (const t of teams) {
    const rating = ratings.get(t.id) ?? {
      rating: 1000,
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
    };
    const reliability = reliabilities.get(t.id) ?? null;
    map.set(t.id, toTeamDetail(t, rating, reliability, stats));
  }
  return map;
}

/** Where `getTeamStrengths` keeps a Team's Strength for a Format. */
export const strengthKey = (teamId: string, format: FormatCode): string => `${teamId}:${format}`;

/**
 * Each Team's Strength for the Format asked, by `strengthKey`. It comes from everyone in the
 * Team now, never from a saved Lineup. One read of the rosters and one of the Player Elos,
 * however many Teams there are.
 */
export async function getTeamStrengths(
  requests: { teamId: string; format: FormatCode }[],
  tx?: RepositoryContext,
): Promise<Map<string, number>> {
  const members = await repo.findActiveMembers([...new Set(requests.map((r) => r.teamId))], tx);
  const elos = await ratingsService.getPlayerElos([...new Set(members.map((m) => m.userId))], tx);
  const elosByTeam = new Map<string, number[]>();
  for (const { teamId, userId } of members) {
    const roster = elosByTeam.get(teamId) ?? [];
    roster.push(elos.get(userId)!.elo);
    elosByTeam.set(teamId, roster);
  }
  return new Map(
    requests.map(({ teamId, format }) => [
      strengthKey(teamId, format),
      strength(elosByTeam.get(teamId) ?? [], SUPPORTED_FORMATIONS[format].playerCount),
    ]),
  );
}

export async function getMyTeams(userId: string): Promise<TeamDetail[]> {
  const teams = await repo.findMyTeams(userId);
  const teamIds = teams.map((t) => t.id);
  const [ratings, reliabilities, stats] = await Promise.all([
    ratingsService.getTeamRatingsBatch(teamIds),
    bookingsService.getTeamReliabilityBatch(teamIds),
    getPlayerStats(teams),
  ]);
  return teams.map((t) => {
    const rating = ratings.get(t.id) ?? {
      rating: 1000,
      matchesPlayed: 0,
      wins: 0,
      draws: 0,
      losses: 0,
    };
    const reliability = reliabilities.get(t.id) ?? null;
    return toTeamDetail(t, rating, reliability, stats);
  });
}

/** The Teams the Player is in now, archived ones included. */
export function getActiveTeamIds(userId: string): Promise<string[]> {
  return repo.findMyTeamIds(userId);
}

export async function updateTeam(
  teamId: string,
  userId: string,
  input: UpdateTeamInput,
): Promise<TeamDetail> {
  await assertActiveCaptain(teamId, userId);
  const updated = await repo.updateTeam(teamId, input);
  const [rating, reliability] = await Promise.all([
    ratingsService.getTeamRating(teamId),
    bookingsService.getTeamReliabilitySummary(teamId),
  ]);
  return toTeamDetailWithStats(updated, rating, reliability);
}

/** `repo.transferCaptain`, refusing when either membership changed meanwhile. */
async function moveCaptaincy(
  teamId: string,
  fromUserId: string,
  toUserId: string,
  tx: RepositoryContext,
): Promise<TeamWithMembers> {
  try {
    return await repo.transferCaptain(teamId, fromUserId, toUserId, tx);
  } catch (err: unknown) {
    if (
      err instanceof Error &&
      (err.message === "STALE_TRANSFER_DEMOTE_FAILED" ||
        err.message === "STALE_TRANSFER_PROMOTE_FAILED")
    ) {
      throw new HttpError(409, "Captain transfer failed due to concurrent modification");
    }
    throw err;
  }
}

export async function transferCaptain(
  teamId: string,
  userId: string,
  input: TransferCaptainInput,
): Promise<TeamDetail> {
  const team = await assertActiveCaptain(teamId, userId);
  if (input.newCaptainUserId === userId) {
    throw new HttpError(409, "Cannot transfer captaincy to yourself");
  }

  const targetMember = team.members.find((m) => m.userId === input.newCaptainUserId);
  if (!targetMember) {
    throw new HttpError(409, "Target user is not an active member of this team");
  }

  const updatedTeam = await withTransaction(async (tx) => {
    // Not while the new Captain is being removed.
    await repo.lockTeam(teamId, tx);
    return moveCaptaincy(teamId, userId, input.newCaptainUserId, tx);
  });
  const [rating, reliability] = await Promise.all([
    ratingsService.getTeamRating(teamId),
    bookingsService.getTeamReliabilitySummary(teamId),
  ]);
  return toTeamDetailWithStats(updatedTeam, rating, reliability);
}

export async function archiveTeam(teamId: string, userId: string): Promise<TeamDetail> {
  const team = await assertActiveCaptain(teamId, userId, true);
  if (team.status === "ARCHIVED") {
    const [rating, reliability] = await Promise.all([
      ratingsService.getTeamRating(teamId),
      bookingsService.getTeamReliabilitySummary(teamId),
    ]);
    return toTeamDetailWithStats(team, rating, reliability);
  }

  const updated = await withTransaction(async (tx) => {
    // From here on, nobody joins.
    await repo.lockTeam(teamId, tx);
    if (await matchesService.hasFutureConfirmedMatch(teamId, new Date(), tx)) {
      throw new HttpError(400, "Cannot archive team with confirmed future matches");
    }
    return repo.updateTeamStatus(teamId, "ARCHIVED", tx);
  });
  await tournamentsService.queueWithdrawals([teamId]);
  const [rating, reliability] = await Promise.all([
    ratingsService.getTeamRating(teamId),
    bookingsService.getTeamReliabilitySummary(teamId),
  ]);
  return toTeamDetailWithStats(updated, rating, reliability);
}

export async function reactivateTeam(teamId: string, userId: string): Promise<TeamDetail> {
  const team = await assertActiveCaptain(teamId, userId, true);
  if (team.status === "ACTIVE") {
    const [rating, reliability] = await Promise.all([
      ratingsService.getTeamRating(teamId),
      bookingsService.getTeamReliabilitySummary(teamId),
    ]);
    return toTeamDetailWithStats(team, rating, reliability);
  }

  const updated = await repo.updateTeamStatus(teamId, "ACTIVE");
  const [rating, reliability] = await Promise.all([
    ratingsService.getTeamRating(teamId),
    bookingsService.getTeamReliabilitySummary(teamId),
  ]);
  return toTeamDetailWithStats(updated, rating, reliability);
}

export async function setLineup(
  teamId: string,
  userId: string,
  format: FormatCode,
  input: SetTeamLineupInput,
): Promise<TeamLineup> {
  const team = await assertActiveCaptain(teamId, userId);
  const activeMemberIds = new Set(team.members.map((m) => m.userId));
  validateLineup(format, input, activeMemberIds);

  const lineup = await withTransaction((tx) =>
    repo.saveLineup(teamId, format, input.formationCode, userId, input.slots, tx),
  );
  return toTeamLineup(lineup);
}

export async function getLineups(teamId: string): Promise<TeamLineup[]> {
  const team = await repo.findTeamById(teamId);
  if (!team) throw new HttpError(404, "Team not found");
  const lineups = await repo.findLineupsByTeamId(teamId);
  return lineups.map(toTeamLineup);
}

export interface SavedLineup {
  formationCode: string;
  updatedAt: Date;
  /** Active members only: the positions of Players who left are missing. */
  slots: {
    userId: string;
    displayName: string;
    avatarUrl: string | null;
    primaryPosition: PlayerPosition | null;
    positionCode: string;
    sortOrder: number;
  }[];
}

/**
 * The Team's saved Lineup for a Format, or null when none is saved. Nobody can change it
 * until `tx` ends.
 */
export async function getSavedLineup(
  teamId: string,
  format: FormatCode,
  tx: RepositoryContext,
): Promise<SavedLineup | null> {
  const lineup = await repo.lockLineupByTeamAndFormat(teamId, format, tx);
  if (!lineup) return null;
  const team = await repo.findTeamById(teamId, tx);
  const members = new Map(team?.members.map((member) => [member.userId, member.user]));
  return {
    formationCode: lineup.formationCode,
    updatedAt: lineup.updatedAt,
    slots: lineup.slots.flatMap(({ userId, positionCode, sortOrder }) => {
      const user = members.get(userId);
      if (!user) return [];
      const { displayName, avatarUrl, position } = user;
      return [{ userId, displayName, avatarUrl, primaryPosition: position, positionCode, sortOrder }];
    }),
  };
}

export async function invite(teamId: string, userId: string, input: InviteInput): Promise<void> {
  const team = await assertActiveCaptain(teamId, userId);
  const byCode = "playerCode" in input;
  const invitee = byCode
    ? await findPlayerByCode(input.playerCode)
    : await repo.findUserByEmail(input.email);
  if (!invitee) {
    const what = byCode ? "code" : "email address";
    throw new HttpError(404, `No Player has that ${what}. Check it with them.`);
  }
  await withTransaction(async (tx) => {
    // One at a time: two taps invite, and tell the Player, once.
    await repo.lockTeam(teamId, tx);
    if (await isActiveTeamMember(teamId, invitee.id, tx)) {
      throw new HttpError(409, "That user is already a team member");
    }
    const waiting = (await repo.findInvitation(teamId, invitee.id, tx))?.status === "PENDING";
    const { id: invitationId } = await repo.upsertInvitation(teamId, invitee.id, userId, tx);
    if (waiting) return;
    await notificationsService.recordOutboxEvent(
      `team:invited:${invitationId}:${Date.now()}`,
      "team.invited",
      { invitationId, inviteeId: invitee.id, teamName: team.name },
      tx,
    );
  });
}

export async function getMyInvitations(userId: string): Promise<Invitation[]> {
  return (await repo.findPendingInvitationsForUser(userId)).map(toInvitation);
}

/**
 * Before a Player joins: until `tx` ends the Team can't be archived, reset its link or lose anyone,
 * and their account can't be deleted. Check that they may join after this, then `addPlayer`.
 */
export async function lockTeamToJoin(
  teamId: string,
  userId: string,
  tx: RepositoryContext,
): Promise<TeamStatus | null> {
  // The account first, in the order a deletion takes them.
  if ((await getDeletedUserIds([userId], tx)).has(userId)) {
    throw new HttpError(401, "User no longer exists");
  }
  return repo.lockTeam(teamId, tx);
}

/**
 * Puts a Player in the Team, by link or by invitation, and tells its Captain. An invitation of
 * theirs to this Team that was waiting is accepted. Changes nothing for someone already in it.
 */
export async function addPlayer(teamId: string, userId: string, tx: RepositoryContext): Promise<void> {
  await repo.acceptPendingInvitation(teamId, userId, tx);
  if (await isActiveTeamMember(teamId, userId, tx)) return;
  const { team, user } = await repo.saveMember(teamId, userId, tx);
  await notificationsService.recordOutboxEvent(
    `${notificationsService.playerJoinedKey(userId)}${teamId}:${Date.now()}`,
    "team.player_joined",
    { teamId, teamName: team.name, playerName: user.displayName },
    tx,
  );
}

export async function acceptInvitation(userId: string, invitationId: string): Promise<TeamDetail> {
  const teamId = await withTransaction(async (tx) => {
    const found = await repo.findInvitationById(invitationId, tx);
    if (!found || found.inviteeId !== userId) throw new HttpError(404, "Invitation not found");

    const teamStatus = await lockTeamToJoin(found.teamId, userId, tx);
    const invitation = await repo.findInvitationById(invitationId, tx);
    if (invitation?.status !== "PENDING") throw new HttpError(409, "Invitation already handled");
    if (teamStatus !== "ACTIVE") throw new HttpError(409, "Cannot join an archived team");

    await addPlayer(found.teamId, userId, tx);
    return found.teamId;
  });
  return getTeam(teamId);
}

export async function declineInvitation(userId: string, invitationId: string): Promise<void> {
  const inv = await repo.findInvitationById(invitationId);
  if (!inv || inv.inviteeId !== userId) throw new HttpError(404, "Invitation not found");
  if (inv.status !== "PENDING") throw new HttpError(409, "Invitation already handled");
  await repo.declineInvitation(inv.id);
}

export async function removeMember(
  teamId: string,
  requesterId: string,
  targetUserId: string,
): Promise<void> {
  await withTransaction(async (tx) => {
    await repo.lockTeam(teamId, tx);
    const team = await repo.findTeamById(teamId, tx);
    if (!team) throw new HttpError(404, "Team not found");
    if (team.status === "ARCHIVED") {
      throw new HttpError(409, "Team is archived and cannot be modified");
    }

    const requester = team.members.find((m) => m.userId === requesterId);
    if (!requester) throw new HttpError(403, "Not a team member");

    const isSelf = requesterId === targetUserId;
    if (!isSelf && requester.role !== "CAPTAIN") {
      throw new HttpError(403, "Only the captain can remove members");
    }

    const target = team.members.find((m) => m.userId === targetUserId);
    if (!target) throw new HttpError(404, "Member not found");
    if (target.role === "CAPTAIN") {
      throw new HttpError(400, "The captain cannot leave or be removed in this version. Transfer captaincy first.");
    }

    await repo.setMembershipLeft(teamId, targetUserId, tx);
    // They may still have the link.
    if (!isSelf) await replaceLiveLink(teamId, tx);
  });
}

/**
 * Validates a match lineup against active team membership and format rules,
 * returning a map of active member player cards for snapshotting.
 */
export async function validateMatchLineup(
  teamId: string,
  format: FormatCode,
  input: {
    formationCode: string;
    slots: Array<{ userId: string; positionCode: string; sortOrder: number }>;
  },
): Promise<Map<string, PlayerCard>> {
  const team = await repo.findTeamById(teamId);
  if (!team) {
    throw new HttpError(404, "Team not found", "NOT_FOUND");
  }
  const stats = await getPlayerStats([team]);
  const activeMemberMap = new Map<string, PlayerCard>();
  const activeMemberIds = new Set<string>();
  for (const m of team.members) {
    activeMemberIds.add(m.userId);
    activeMemberMap.set(m.userId, toPlayerCard(m, stats));
  }
  validateLineup(format, input as any, activeMemberIds);
  return activeMemberMap;
}

export interface TeamPlayer {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
}

/**
 * Whom a match in this City and Format can interest: the Captains of the Teams with that home city
 * that play the Format. A Team plays those it has a saved Lineup for, or may play any without one.
 */
export function getCaptainsByFormat(city: City, format: MatchFormat): Promise<string[]> {
  return repo.findCaptainsByFormat(city, format);
}

/** The Captains of these Teams now. A Team with no Player left has none. */
export async function getCaptainsOf(teamIds: string[], tx: RepositoryContext): Promise<string[]> {
  const teams = await repo.findTeamsByIds(teamIds, tx);
  return teams.flatMap((team) => team.members.filter((m) => m.role === "CAPTAIN").map((m) => m.userId));
}

/** Who is in each of these Teams now. */
export async function getTeamPlayers(
  teamIds: string[],
  tx?: RepositoryContext,
): Promise<Map<string, TeamPlayer[]>> {
  const teams = await repo.findTeamsByIds(teamIds, tx);
  return new Map(
    teams.map((team) => [
      team.id,
      team.members.map(({ user: { id, displayName, avatarUrl } }) => ({ userId: id, displayName, avatarUrl })),
    ]),
  );
}

/**
 * Before writing something about their Players: until `tx` ends none can delete their account, and
 * the Teams can't be archived. Two transactions can both hold it, unless one asks for it `alone`.
 */
export function lockTeams(
  teamIds: string[],
  tx: RepositoryContext,
  { alone = false }: { alone?: boolean } = {},
): Promise<{ id: string; status: TeamStatus }[]> {
  return repo.lockTeams(teamIds, alone, tx);
}

/** The same for one Team, held by one transaction at a time. Null if there is no such Team. */
export function lockTeam(teamId: string, tx: RepositoryContext): Promise<TeamStatus | null> {
  return repo.lockTeam(teamId, tx);
}

const TEAMS_CHANGED = "Your Teams changed. Check who takes over each one, then try again.";

/** One Team's unfinished business, passing from a deleted account to the Team's Captain. */
export interface CaptainHandover {
  teamId: string;
  fromUserId: string;
  toUserId: string;
}

export interface TeamsLeft {
  /** The Captain now of every other Team the Player is or was in. */
  captains: { teamId: string; captainId: string }[];
  /** Teams left without a Player, now archived. */
  emptyTeamIds: string[];
}

/**
 * Takes a Player who is deleting their account out of every Team (Spec 20). `newCaptains` must
 * name an active member for each Team they captain that has other Players, and no other Team.
 */
export async function leaveAllTeams(
  userId: string,
  newCaptains: { teamId: string; userId: string }[],
  tx: RepositoryContext,
): Promise<TeamsLeft> {
  const teams = await repo.findTeamsByIds(await repo.lockTeamsOfPlayer(userId, tx), tx);
  const chosen = new Map(newCaptains.map((choice) => [choice.teamId, choice.userId]));
  const left: TeamsLeft = { captains: [], emptyTeamIds: [] };

  for (const team of teams) {
    const membership = team.members.find((m) => m.userId === userId);
    const others = team.members.filter((m) => m.userId !== userId);
    let captainId = others.find((m) => m.role === "CAPTAIN")?.userId;

    if (membership?.role === "CAPTAIN" && others.length > 0) {
      captainId = chosen.get(team.id);
      chosen.delete(team.id);
      if (!captainId) {
        throw new HttpError(409, `Choose a new Captain for ${team.name} first.`, "CONFLICT", {
          teamId: team.id,
        });
      }
      if (!others.some((m) => m.userId === captainId)) throw new HttpError(409, TEAMS_CHANGED);
      await moveCaptaincy(team.id, userId, captainId, tx);
    }

    if (membership) {
      const role = others.length > 0 ? "MEMBER" : "CAPTAIN";
      if (!(await repo.endMembership(team.id, userId, role, tx))) {
        throw new HttpError(409, TEAMS_CHANGED);
      }
    }
    if (captainId) {
      await repo.reassignPendingInvitations(team.id, userId, captainId, tx);
      left.captains.push({ teamId: team.id, captainId });
    } else if (membership) {
      await repo.deletePendingInvitationsToTeam(team.id, tx);
      await repo.updateTeamStatus(team.id, "ARCHIVED", tx);
      left.emptyTeamIds.push(team.id);
    }
  }

  // A choice for a Team they don't captain, or are now alone in: what they agreed to is out of date.
  if (chosen.size > 0) throw new HttpError(409, TEAMS_CHANGED);
  await repo.deleteInvitationsReceived(userId, tx);
  return left;
}
