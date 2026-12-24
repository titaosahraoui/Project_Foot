import type { DivisionLevel, PlayerPosition, PlayerRatingSummary, SkillLevel } from "@footconnect/shared";
import { playerEloWords } from "./player-elo-words";
import { BIO_MAX } from "./profile-form";

/**
 * The Player card on Profile: the position band, skill pips, the Team counts and the Player Elo
 * along the bottom, and the bio's character count.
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

export interface ProfileElo {
  value: number | null;
  /** The badge under the number, which carries the Division's word. */
  division: DivisionLevel | null;
  /** The line under the number when there is no badge: Placement, or a failure. */
  caption: string;
  spoken: string;
}

/**
 * Your Player Elo along the card's bottom. `rating` is undefined until it loads; one that has loaded
 * stays when a later refresh fails.
 */
export function profileElo(rating: PlayerRatingSummary | undefined, failed: boolean): ProfileElo {
  if (!rating) {
    return failed
      ? { value: null, division: null, caption: "Couldn't load", spoken: "Player Elo, couldn't load" }
      : { value: null, division: null, caption: "", spoken: "Player Elo loading" };
  }
  const { elo: value, division } = rating;
  const words = playerEloWords(rating);
  return {
    value,
    division,
    caption: division === null ? words.caption : "",
    spoken: value === null ? `Player Elo, ${words.label}` : `Player ${words.label}`,
  };
}

/** "About you"'s count, trimmed as it's saved: "120 / 500", and whether it's over. */
export function bioCount(bio: string): { text: string; over: boolean } {
  const length = bio.trim().length;
  return { text: `${length} / ${BIO_MAX}`, over: length > BIO_MAX };
}
