import type { PlayerPosition, SkillLevel } from "@footconnect/shared";
import { BIO_MAX } from "./profile-form";

/**
 * The Player card on Profile: the position band, skill pips, the Team counts along the bottom and
 * the bio's character count. The Player Elo beside the counts is worded in `player-elo-words`.
 */

const POSITION_WORD: Record<PlayerPosition, string> = {
  GK: "Goalkeeper",
  DEF: "Defender",
  MID: "Midfielder",
  FWD: "Forward",
  FLEX: "Any position",
};

const SKILL_WORD: Record<SkillLevel, string> = {
  BEGINNER: "Beginner",
  INTERMEDIATE: "Intermediate",
  ADVANCED: "Advanced",
  PRO: "Pro",
};

const SKILL_ORDER: readonly SkillLevel[] = ["BEGINNER", "INTERMEDIATE", "ADVANCED", "PRO"];

export const POSITIONS = Object.keys(POSITION_WORD) as PlayerPosition[];
export const SKILL_LEVELS = SKILL_ORDER;

export function positionWord(position: PlayerPosition): string {
  return POSITION_WORD[position];
}

export function skillWord(level: SkillLevel): string {
  return SKILL_WORD[level];
}

/** The card's band: the position code big, and its word. */
export function positionBand(position: PlayerPosition | null): { code: string; word: string } {
  if (!position) return { code: "—", word: "No position yet" };
  return { code: position, word: POSITION_WORD[position] };
}

/** Skill level as four pips and a word, with the words a screen reader hears. */
export function skillPips(level: SkillLevel | null): { filled: number; word: string; label: string } {
  if (!level) return { filled: 0, word: "Not set", label: "Skill level, not set" };
  const filled = SKILL_ORDER.indexOf(level) + 1;
  return { filled, word: SKILL_WORD[level], label: `Skill level, ${SKILL_WORD[level]}, ${filled} of 4` };
}

interface CardTeam {
  members: readonly { userId: string; teamRole?: "CAPTAIN" | "MEMBER"; role?: "CAPTAIN" | "MEMBER" }[];
}

/** Your Teams and the ones you captain, along the card's bottom beside your Player Elo. */
export function profileNumbers(
  teams: readonly CardTeam[],
  userId: string | undefined,
): { teams: number; captainOf: number } {
  return {
    teams: teams.length,
    captainOf: userId
      ? teams.filter((t) => t.members.some((m) => m.userId === userId && (m.teamRole ?? m.role) === "CAPTAIN")).length
      : 0,
  };
}

/** "About you"'s count, trimmed as it's saved: "120 / 500", and whether it's over. */
export function bioCount(bio: string): { text: string; over: boolean } {
  const length = bio.trim().length;
  return { text: `${length} / ${BIO_MAX}`, over: length > BIO_MAX };
}
