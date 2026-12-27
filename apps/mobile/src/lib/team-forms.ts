import { createTeamSchema, inviteSchema, type InviteInput } from "@footconnect/shared";
import type { FormCheck } from "./form-problems";

const NAME_MIN = 2;
const NAME_MAX = 50;

/** New Team's one field: a name of 2 to 50 characters, trimmed. */
export function checkTeamName(name: string): FormCheck<{ name: string }> {
  const trimmed = name.trim();
  const problem =
    trimmed.length === 0
      ? "Enter a Team name."
      : trimmed.length < NAME_MIN
        ? `Use at least ${NAME_MIN} characters.`
        : trimmed.length > NAME_MAX
          ? `Use ${NAME_MAX} characters or fewer.`
          : undefined;
  if (problem) return { ok: false, problems: [{ field: "name", message: problem }] };
  return { ok: true, input: { name: createTeamSchema.shape.name.parse(trimmed) } };
}

/** The Player a Captain invites: anything with an @ is an email address, the rest a Player code. */
export function checkInvite(typed: string): FormCheck<InviteInput> {
  const trimmed = typed.trim();
  const isEmail = trimmed.includes("@");
  const parsed = inviteSchema.safeParse(isEmail ? { email: trimmed } : { playerCode: trimmed });
  if (parsed.success) return { ok: true, input: parsed.data };
  const message = !trimmed
    ? "Enter the Player's email address or Player code."
    : isEmail
      ? "Enter an email address like name@example.com."
      : "Enter an email address, or a Player code like K7M-4QX.";
  return { ok: false, problems: [{ field: "invitee", message }] };
}
