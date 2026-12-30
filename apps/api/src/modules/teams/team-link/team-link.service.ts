import {
  TEAM_CODE_NOT_WORKING,
  type TeamDetail,
  type TeamLink,
  type TeamLinkPreview,
} from "@footconnect/shared";
import type { TeamLink as TeamLinkRow } from "@prisma/client";
import { withTransaction } from "../../../lib/transaction";
import { HttpError } from "../../../middleware/error-handler";
import * as ratingsService from "../../ratings/ratings.service";
import * as teamsRepo from "../teams.repository";
import * as teamsService from "../teams.service";
import { newLink } from "./new-link";
import * as repo from "./team-link.repository";

const toTeamLink = ({ code, expiresAt }: TeamLinkRow): TeamLink => ({
  code,
  expiresAt: expiresAt.toISOString(),
});

const notWorking = () => new HttpError(404, TEAM_CODE_NOT_WORKING, "NOT_FOUND");

// ---- The Captain ----

/** The Team's link, or null when it has none or it has expired. */
export async function getLink(teamId: string, userId: string): Promise<TeamLink | null> {
  return withTransaction(async (tx) => {
    // So the link belongs to the Captain it is checked for.
    await teamsRepo.lockTeam(teamId, tx);
    await teamsService.assertActiveCaptain(teamId, userId, false, tx);
    const link = await repo.findLiveLink(teamId, new Date(), tx);
    return link && toTeamLink(link);
  });
}

/** The Team's link, made now if it has none. `reset` always makes a new one, and the old one stops working. */
export async function createLink(
  teamId: string,
  userId: string,
  { reset = false } = {},
): Promise<TeamLink> {
  return withTransaction(async (tx) => {
    await teamsRepo.lockTeam(teamId, tx);
    await teamsService.assertActiveCaptain(teamId, userId, false, tx);
    const now = new Date();
    const current = reset ? null : await repo.findLiveLink(teamId, now, tx);
    return toTeamLink(current ?? (await repo.saveLink(newLink(teamId, now), tx)));
  });
}

// ---- A Player with a code ----

export async function lookUpCode(userId: string, code: string): Promise<TeamLinkPreview> {
  const teamId = await repo.findTeamIdToJoin(code, new Date());
  const team = teamId && (await teamsRepo.findTeamById(teamId));
  const captain = team && team.members.find((member) => member.role === "CAPTAIN");
  if (!captain) throw notWorking();
  const { division } = await ratingsService.getTeamRating(team.id);
  return {
    id: team.id,
    name: team.name,
    logoUrl: team.logoUrl,
    city: team.city,
    division: division ?? null,
    memberCount: team.members.length,
    captainName: captain.user.displayName,
    isMember: team.members.some((member) => member.userId === userId),
  };
}

/** Puts the Player in the code's Team at once. Someone already in it just gets the Team. */
export async function joinWithCode(userId: string, code: string): Promise<TeamDetail> {
  const teamId = await repo.findTeamIdToJoin(code, new Date());
  if (!teamId) throw notWorking();
  await withTransaction(async (tx) => {
    await teamsService.lockTeamToJoin(teamId, userId, tx);
    // Again, now that it holds: the link may have been reset, or the Team archived, meanwhile.
    if (!(await repo.findTeamIdToJoin(code, new Date(), tx))) throw notWorking();
    await teamsService.addPlayer(teamId, userId, tx);
  });
  return teamsService.getTeam(teamId);
}
