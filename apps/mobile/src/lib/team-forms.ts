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

/** The email address of the Player a Captain invites. */
export function checkInvite(email: string): FormCheck<InviteInput> {
  const trimmed = email.trim();
  if (trimmed.length === 0) {
    return { ok: false, problems: [{ field: "email", message: "Enter the Player's email address." }] };
  }
  const parsed = inviteSchema.safeParse({ email: trimmed });
  if (!parsed.success) {
    return { ok: false, problems: [{ field: "email", message: "Enter an email address like name@example.com." }] };
  }
  return { ok: true, input: parsed.data };
}
