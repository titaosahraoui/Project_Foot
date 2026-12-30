import { randomInt } from "node:crypto";
import { CODE_CHARACTERS, TEAM_CODE_LENGTH } from "@footconnect/shared";
import type { TeamLink } from "@prisma/client";
import type { RepositoryContext } from "../../../lib/transaction";
import * as repo from "./team-link.repository";

const LINK_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** Whoever has the code can join, so unlike a Player code it must not be guessable. */
const newCode = () =>
  Array.from({ length: TEAM_CODE_LENGTH }, () => CODE_CHARACTERS[randomInt(CODE_CHARACTERS.length)]).join("");

export const newLink = (teamId: string, now: Date): TeamLink => ({
  teamId,
  code: newCode(),
  expiresAt: new Date(now.getTime() + LINK_LIFETIME_MS),
});

/** Makes the Team's link stop working, with a new one in its place. Lock the Team first. */
export async function replaceLiveLink(teamId: string, tx: RepositoryContext): Promise<void> {
  const now = new Date();
  if (await repo.findLiveLink(teamId, now, tx)) await repo.saveLink(newLink(teamId, now), tx);
}
