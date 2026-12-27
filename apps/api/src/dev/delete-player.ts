import { emailSchema } from "@footconnect/shared";
import * as accountDeletion from "../modules/users/account-deletion/account-deletion.service";

/**
 * Command-line entry for staff: deletes the account of a Player who can't do it in the app.
 * Without `confirm` it writes nothing and says what would happen.
 */
export async function deletePlayer({
  email,
  captains,
  confirm,
}: {
  email: string;
  /** One `<team id>=<player id>` for each Team that needs a new Captain. */
  captains: string[];
  confirm: boolean;
}): Promise<{
  lines: string[];
  /** A Team still needs a new Captain, so the account can't be deleted. */
  blocked: boolean;
  deleted: boolean;
}> {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) throw new Error(`"${email}" isn't an email address.`);
  const plan = await accountDeletion.planPlayerDeletion(parsed.data, captains.map(readCaptain));

  const lines = [`Player: ${plan.displayName} (${parsed.data})`];
  for (const { id, name, players, newCaptainId } of plan.toHandOver) {
    const newCaptain = players.find((player) => player.userId === newCaptainId);
    if (newCaptain) {
      lines.push(`- ${name}: ${newCaptain.displayName} becomes its Captain.`);
      continue;
    }
    lines.push(`- ${name} needs a new Captain. Ask the Player who takes over, then add one of:`);
    for (const player of players) {
      lines.push(`    --captain ${id}=${player.userId}   (${player.displayName})`);
    }
  }
  for (const name of plan.toArchive) {
    lines.push(
      `- ${name} is archived: nobody else is in it. Its open challenges and upcoming Bookings are cancelled.`,
    );
  }
  for (const name of plan.toLeave) lines.push(`- They leave ${name}.`);

  const blocked = plan.toHandOver.some((team) => team.newCaptainId === null);
  if (!confirm || blocked) return { lines, blocked, deleted: false };

  await accountDeletion.deletePlayer(plan);
  return { lines, blocked, deleted: true };
}

function readCaptain(choice: string): { teamId: string; userId: string } {
  const [teamId, userId, ...rest] = choice.split("=");
  if (!teamId || !userId || rest.length > 0) {
    throw new Error(`"--captain ${choice}" must be <team id>=<player id>.`);
  }
  return { teamId, userId };
}
