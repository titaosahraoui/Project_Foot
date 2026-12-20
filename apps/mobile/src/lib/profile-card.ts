import type { PlayerPosition, SkillLevel } from "@footconnect/shared";
import { BIO_MAX } from "./profile-form";

/**
 * The Player card on Profile: the position band, skill pips, the numbers along the bottom and the
 * bio's character count. Worked out in the app; the API sends no Player numbers.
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
  name: string;
  competitive: { rating: number; matchesPlayed: number };
  members: readonly { userId: string; teamRole?: "CAPTAIN" | "MEMBER"; role?: "CAPTAIN" | "MEMBER" }[];
}

/**
 * The numbers along the card's bottom: your Teams, the ones you captain, and Best Elo, the highest
 * current Elo among your Teams with that Team's name. A Team with no verified match has no Elo to
 * show yet, so it's left out of Best Elo.
 */
export function profileNumbers(
  teams: readonly CardTeam[],
  userId: string | undefined,
): { teams: number; captainOf: number; bestElo: { elo: number; teamName: string } | null } {
  const rated = teams.filter((t) => t.competitive.matchesPlayed > 0);
  const best = rated.reduce<CardTeam | null>((top, t) => (!top || t.competitive.rating > top.competitive.rating ? t : top), null);
  return {
    teams: teams.length,
    captainOf: userId
      ? teams.filter((t) => t.members.some((m) => m.userId === userId && (m.teamRole ?? m.role) === "CAPTAIN")).length
      : 0,
    bestElo: best ? { elo: Math.round(best.competitive.rating), teamName: best.name } : null,
  };
}

/** "About you"'s count, trimmed as it's saved: "120 / 500", and whether it's over. */
export function bioCount(bio: string): { text: string; over: boolean } {
  const length = bio.trim().length;
  return { text: `${length} / ${BIO_MAX}`, over: length > BIO_MAX };
}
