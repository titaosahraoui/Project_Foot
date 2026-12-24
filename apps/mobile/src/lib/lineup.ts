/**
 * The Lineup's rules for the Team tab: each Format's formation and where its positions sit on the
 * pitch, what a Lineup still needs before it can be saved, which Format the tab opens on, and the
 * words on a player card. No React and no API calls.
 */

import type { FormatCode, PlayerRatingSummary } from "@footconnect/shared";
import { FORMAT_LABEL } from "./booking-flow";
import { playerEloWords } from "./player-elo-words";

/** The line a position plays in. It colours the band on its player card; the bench is grey. */
export type Line = "keeper" | "defence" | "midfield" | "attack";

export interface FormationPosition {
  code: string;
  label: string;
  line: Line;
  /** Centre of the position, as a share of the pitch's width (0 left, 1 right). */
  x: number;
  /** Centre of the position, as a share of the pitch's height (0 the far goal, 1 our goal). */
  y: number;
}

export interface Formation {
  formationCode: string;
  playerCount: number;
  /** The pitch's width over its height: taller than it is wide. */
  aspect: number;
  /** A player card's width as a share of the pitch's width. */
  cardWidth: number;
  positions: FormationPosition[];
}

/** A player card is portrait: its height over its width. */
export const CARD_RATIO = 1.36;

/** The formations the API accepts (`SUPPORTED_FORMATIONS`), with where each position sits. */
export const FORMATIONS: Record<FormatCode, Formation> = {
  FIVE_A_SIDE: {
    formationCode: "1-2-1",
    playerCount: 5,
    aspect: 0.62,
    cardWidth: 0.26,
    positions: [
      { code: "GK", label: "Goalkeeper", line: "keeper", x: 0.5, y: 0.86 },
      { code: "LB", label: "Left back", line: "defence", x: 0.25, y: 0.62 },
      { code: "RB", label: "Right back", line: "defence", x: 0.75, y: 0.62 },
      { code: "CM", label: "Centre midfield", line: "midfield", x: 0.5, y: 0.38 },
      { code: "ST", label: "Striker", line: "attack", x: 0.5, y: 0.14 },
    ],
  },
  SEVEN_A_SIDE: {
    formationCode: "2-3-1",
    playerCount: 7,
    aspect: 0.62,
    cardWidth: 0.24,
    positions: [
      { code: "GK", label: "Goalkeeper", line: "keeper", x: 0.5, y: 0.88 },
      { code: "LCB", label: "Left centre back", line: "defence", x: 0.3, y: 0.66 },
      { code: "RCB", label: "Right centre back", line: "defence", x: 0.7, y: 0.66 },
      { code: "LM", label: "Left midfield", line: "midfield", x: 0.18, y: 0.42 },
      { code: "CM", label: "Centre midfield", line: "midfield", x: 0.5, y: 0.42 },
      { code: "RM", label: "Right midfield", line: "midfield", x: 0.82, y: 0.42 },
      { code: "ST", label: "Striker", line: "attack", x: 0.5, y: 0.16 },
    ],
  },
  ELEVEN_A_SIDE: {
    formationCode: "4-4-2",
    playerCount: 11,
    aspect: 0.74,
    cardWidth: 0.19,
    positions: [
      { code: "GK", label: "Goalkeeper", line: "keeper", x: 0.5, y: 0.89 },
      { code: "LB", label: "Left back", line: "defence", x: 0.14, y: 0.68 },
      { code: "LCB", label: "Left centre back", line: "defence", x: 0.38, y: 0.68 },
      { code: "RCB", label: "Right centre back", line: "defence", x: 0.62, y: 0.68 },
      { code: "RB", label: "Right back", line: "defence", x: 0.86, y: 0.68 },
      { code: "LM", label: "Left midfield", line: "midfield", x: 0.14, y: 0.45 },
      { code: "LCM", label: "Left centre midfield", line: "midfield", x: 0.38, y: 0.45 },
      { code: "RCM", label: "Right centre midfield", line: "midfield", x: 0.62, y: 0.45 },
      { code: "RM", label: "Right midfield", line: "midfield", x: 0.86, y: 0.45 },
      { code: "LST", label: "Left striker", line: "attack", x: 0.36, y: 0.2 },
      { code: "RST", label: "Right striker", line: "attack", x: 0.64, y: 0.2 },
    ],
  },
};

export const FORMATS: FormatCode[] = ["FIVE_A_SIDE", "SEVEN_A_SIDE", "ELEVEN_A_SIDE"];

/** A Lineup being edited: position code → the Player's user id. */
export type LineupDraft = ReadonlyMap<string, string>;

/**
 * Whether the Lineup can be saved, and if not, what's missing: "4 of 5 positions chosen", then
 * "Choose a goalkeeper" when the goalkeeper is the only position left.
 */
export function lineupProgress(
  format: FormatCode,
  draft: LineupDraft,
  rosterSize: number,
): { ready: boolean; missing: string | null } {
  const { playerCount, positions } = FORMATIONS[format];
  if (rosterSize < playerCount) {
    return { ready: false, missing: `${FORMAT_LABEL[format]} needs ${playerCount} Players. The Team has ${rosterSize}` };
  }
  const chosen = positions.filter((p) => draft.has(p.code)).length;
  if (chosen === playerCount - 1 && !draft.has(GOALKEEPER)) return { ready: false, missing: "Choose a goalkeeper" };
  if (chosen < playerCount) return { ready: false, missing: `${chosen} of ${playerCount} positions chosen` };
  return { ready: true, missing: null };
}

/**
 * The Format the Team tab opens on: the next match's, otherwise the most recently saved Lineup's,
 * otherwise 5v5.
 */
export function openingFormat({
  nextMatch,
  lineups,
}: {
  nextMatch: { format: FormatCode } | undefined | null;
  lineups: readonly { format: FormatCode; updatedAt: string }[];
}): FormatCode {
  if (nextMatch) return nextMatch.format;
  const latest = [...lineups].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))[0];
  return latest?.format ?? "FIVE_A_SIDE";
}

export interface PitchLayout {
  width: number;
  height: number;
  cardWidth: number;
  cardHeight: number;
  /** Each position's card, with its top-left corner on the pitch, in the formation's order. */
  cards: (FormationPosition & { left: number; top: number })[];
}

/** Where each player card sits on a pitch `width` points wide, for one Format. */
export function pitchLayout(format: FormatCode, width: number): PitchLayout {
  const formation = FORMATIONS[format];
  const height = width / formation.aspect;
  const cardWidth = width * formation.cardWidth;
  const cardHeight = cardWidth * CARD_RATIO;
  return {
    width,
    height,
    cardWidth,
    cardHeight,
    cards: formation.positions.map((p) => ({
      ...p,
      left: p.x * width - cardWidth / 2,
      top: p.y * height - cardHeight / 2,
    })),
  };
}

/** The surname as printed on a shirt: the last word of the name, in capitals. */
export function shirtName(displayName: string): string {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  return (parts[parts.length - 1] ?? "").toUpperCase();
}

/** Matches played (verified Appearances) on a player card. */
export function matchesPlayed(appearances: number): string {
  return `${appearances} MP`;
}

/** Matches played, spoken: "8 matches played". */
export function matchesPlayedLabel(appearances: number): string {
  return `${appearances} ${appearances === 1 ? "match" : "matches"} played`;
}

interface LabelledPlayer {
  displayName: string;
  verifiedAppearances: number;
  playerRating?: PlayerRatingSummary | undefined;
}

/** A Player as their card reads: the name, the Captain, the Elo and Division or Placement, matches played. */
export function playerCardLabel(player: LabelledPlayer, isCaptain: boolean): string {
  return [
    player.displayName,
    isCaptain ? "Captain" : undefined,
    playerEloWords(player.playerRating).label,
    matchesPlayedLabel(player.verifiedAppearances),
  ]
    .filter(Boolean)
    .join(", ");
}

/** A player card's name for a screen reader, as one item: the position, then its Player. */
export function cardLabel({
  positionLabel,
  player,
  isCaptain,
}: {
  positionLabel: string;
  player: LabelledPlayer | undefined;
  isCaptain: boolean;
}): string {
  if (!player) return `${positionLabel}, no Player chosen`;
  return `${positionLabel}, ${playerCardLabel(player, isCaptain)}`;
}

/** Where a Player is now, under their card in the pick sheet for position `here`. */
export function pickNote(now: string | undefined, here: string): string {
  if (!now) return "On the bench";
  if (now === here) return "Chosen for this position";
  return `Now at ${now}. Choosing moves them here`;
}

/** What a Player (not the Captain) reads above the Lineup. */
export function readOnlyCaption(format: FormatCode, hasLineup: boolean): string {
  return hasLineup
    ? `The Captain's ${FORMATIONS[format].formationCode} Lineup`
    : "The Captain hasn't set a Lineup for this Format yet.";
}

/** The Players who aren't in the Lineup, in the roster's order. */
export function bench<T extends { userId: string }>(members: readonly T[], draft: LineupDraft): T[] {
  const chosen = new Set(draft.values());
  return members.filter((m) => !chosen.has(m.userId));
}

/** Whether the Lineup being edited differs from the saved one. */
export function lineupChanged(
  draft: LineupDraft,
  saved: readonly { positionCode: string; userId: string }[],
): boolean {
  if (draft.size !== saved.length) return true;
  return saved.some((s) => draft.get(s.positionCode) !== s.userId);
}

/** The goalkeeper's position code: the one position every formation has, and the one a Lineup must fill. */
export const GOALKEEPER = "GK";

/** A position in a Format's formation, by its code. */
export function positionFor(format: FormatCode, code: string): FormationPosition | undefined {
  return FORMATIONS[format].positions.find((p) => p.code === code);
}

/**
 * The Lineup after a choice in the pick sheet: the Player goes to the position and leaves any
 * other; whoever held it goes to the bench. `null` clears the position. Returns a new Lineup.
 */
export function choosePlayer(draft: LineupDraft, positionCode: string, userId: string | null): Map<string, string> {
  const next = new Map(draft);
  if (userId) {
    for (const [pos, id] of next) if (id === userId) next.delete(pos);
    next.set(positionCode, userId);
  } else {
    next.delete(positionCode);
  }
  return next;
}

/** The position the grey Save Lineup opens: the goalkeeper first, then the first empty one. */
export function positionToFill(format: FormatCode, draft: LineupDraft): string | undefined {
  if (!draft.has(GOALKEEPER)) return GOALKEEPER;
  return FORMATIONS[format].positions.find((p) => !draft.has(p.code))?.code;
}
