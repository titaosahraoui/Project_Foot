/**
 * Pure summaries behind the Team list and Team detail screens.
 * No React, no API calls: screens pass in API data and render the result.
 */

import { playerPositionSchema, type PlayerPosition } from "@footconnect/shared";
import { getReliabilityBadgeInfo, type ReliabilityBadgeInfo } from "./competition-ui";
import { getRatingDisplay, type RatingDisplay } from "./rating-display";

interface RosterMember {
  userId: string;
  teamRole?: "CAPTAIN" | "MEMBER";
  role?: "CAPTAIN" | "MEMBER";
  displayName: string;
  primaryPosition?: PlayerPosition | null;
}

const POSITION_ORDER = playerPositionSchema.options;

/** Pitch order GK → FLEX; members with no position set come last. */
function positionRank(p: PlayerPosition | null | undefined): number {
  return p ? POSITION_ORDER.indexOf(p) : POSITION_ORDER.length;
}

export function isCaptainMember(m: RosterMember): boolean {
  return (m.teamRole ?? m.role) === "CAPTAIN";
}

/** The Teams the viewer captains, in the order given. */
export function teamsCaptainedBy<T extends { members: readonly RosterMember[] }>(
  teams: readonly T[],
  userId: string | undefined,
): T[] {
  if (!userId) return [];
  return teams.filter((t) => t.members.some((m) => m.userId === userId && isCaptainMember(m)));
}

/**
 * The Team Home and the Team tab show: the one the viewer chose in Your Teams while they're still
 * in it, otherwise the first Team they captain, otherwise their first Team.
 */
export function activeTeam<T extends { id: string; members: readonly RosterMember[] }>(
  teams: readonly T[],
  userId: string | undefined,
  chosenId?: string,
): T | undefined {
  const chosen = chosenId ? teams.find((t) => t.id === chosenId) : undefined;
  return chosen ?? teamsCaptainedBy(teams, userId)[0] ?? teams[0];
}

/** Captain first, then the remaining members by position, then name. */
export function orderTeamMembers<T extends RosterMember>(members: readonly T[]): T[] {
  return [...members].sort((a, b) => {
    const ca = isCaptainMember(a);
    const cb = isCaptainMember(b);
    if (ca !== cb) return ca ? -1 : 1;
    return (
      positionRank(a.primaryPosition) - positionRank(b.primaryPosition) ||
      a.displayName.localeCompare(b.displayName)
    );
  });
}

interface SummarizableTeam {
  memberCount: number;
  competitive: { rating: number; matchesPlayed: number; wins: number; draws: number; losses: number };
  members: readonly RosterMember[];
}

export interface TeamListSummary {
  viewerIsCaptain: boolean;
  positionLabel: "Captain" | "Member";
  rating: RatingDisplay;
  record: string;
  playersLabel: string;
}

export function summarizeTeamForList(team: SummarizableTeam, viewerId: string | undefined): TeamListSummary {
  const viewerIsCaptain = team.members.some((m) => m.userId === viewerId && isCaptainMember(m));
  const c = team.competitive;
  return {
    viewerIsCaptain,
    positionLabel: viewerIsCaptain ? "Captain" : "Member",
    rating: getRatingDisplay(c),
    record: `${c.wins}W ${c.draws}D ${c.losses}L`,
    playersLabel: `${team.memberCount} ${team.memberCount === 1 ? "player" : "players"}`,
  };
}

export function countPendingInvitations(invitations: readonly { status: string }[] | undefined): number {
  return invitations?.filter((i) => i.status === "PENDING").length ?? 0;
}

interface DetailTeam extends SummarizableTeam {
  status: "ACTIVE" | "ARCHIVED";
  reliability?: Parameters<typeof getReliabilityBadgeInfo>[0];
}

export interface TeamDetailSummary<M extends RosterMember> extends TeamListSummary {
  reliability: ReliabilityBadgeInfo;
  members: M[];
  /** Captain-only controls (invite, transfer, remove, archive) are shown. */
  canManage: boolean;
  canEditLineup: boolean;
  isArchived: boolean;
}

export function summarizeTeamDetail<M extends RosterMember>(
  team: DetailTeam & { members: readonly M[] },
  viewerId: string | undefined,
): TeamDetailSummary<M> {
  const base = summarizeTeamForList(team, viewerId);
  const isArchived = team.status === "ARCHIVED";
  return {
    ...base,
    reliability: getReliabilityBadgeInfo(team.reliability),
    members: orderTeamMembers(team.members),
    canManage: base.viewerIsCaptain,
    canEditLineup: base.viewerIsCaptain && !isArchived,
    isArchived,
  };
}

/** The details under the Team's name in its top bar: "8 Players", and "You're the Captain" for the Captain. */
export function teamTitleDetails(memberCount: number, viewerIsCaptain: boolean): string[] {
  const players = `${memberCount} ${memberCount === 1 ? "Player" : "Players"}`;
  return viewerIsCaptain ? [players, "You're the Captain"] : [players];
}
