/**
 * What deleting an account does to the Player's Teams, and the form's check. No React, no API calls.
 */

import type { DeleteAccountInput } from "@footconnect/shared";
import type { FormCheck } from "./form-problems";
import type { Choice } from "./matchmaking-forms";
import { teamsCaptainedBy } from "./team-summary";

interface DeletionTeam {
  id: string;
  name: string;
  status: "ACTIVE" | "ARCHIVED";
  members: readonly { userId: string; displayName: string; teamRole?: "CAPTAIN" | "MEMBER" }[];
}

export interface DeletionPlan {
  /** Teams the Player captains that have other Players: each needs a new Captain. */
  toHandOver: { teamId: string; name: string; players: Choice[] }[];
  /** Names of active Teams nobody else is in, which will be archived. */
  toArchive: string[];
}

export function deletionPlan(teams: readonly DeletionTeam[], userId: string | undefined): DeletionPlan {
  const plan: DeletionPlan = { toHandOver: [], toArchive: [] };
  for (const team of teamsCaptainedBy(teams, userId)) {
    const players = team.members
      .filter((m) => m.userId !== userId)
      .map((m) => ({ value: m.userId, label: m.displayName }));
    if (players.length > 0) plan.toHandOver.push({ teamId: team.id, name: team.name, players });
    else if (team.status === "ACTIVE") plan.toArchive.push(team.name);
  }
  return plan;
}

/** The form's key for the new Captain of a Team. */
export const captainField = (teamId: string): string => `captain-${teamId}`;

/**
 * `newCaptains` maps a Team's id to the Player chosen for it. `password` is undefined for a Player
 * without one, who confirms with Google or Apple afterwards.
 */
export function checkDeleteAccount(
  plan: DeletionPlan,
  { password, newCaptains }: { password: string | undefined; newCaptains: Readonly<Record<string, string>> },
): FormCheck<DeleteAccountInput> {
  const chosen = plan.toHandOver.map(({ teamId, players }) => ({
    teamId,
    // A Player who has left the Team since is no longer a choice.
    userId: players.find((p) => p.value === newCaptains[teamId])?.value ?? "",
  }));
  const problems = chosen
    .filter((choice) => choice.userId === "")
    .map((choice) => ({ field: captainField(choice.teamId), message: "Choose the new Captain." }));
  if (password === "") problems.push({ field: "password", message: "Enter your password." });
  return problems.length > 0
    ? { ok: false, problems }
    : { ok: true, input: { ...(password && { password }), newCaptains: chosen } };
}

/** "Hydra FC", "Hydra FC and Kouba United", "Hydra FC, Kouba United and Oran Stars". */
export function listNames(names: readonly string[]): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
