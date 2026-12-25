import type { DivisionLevel } from "@footconnect/shared";
import type { BallPieceName } from "./division-ball";

/**
 * The stitch, the Promotion's animation, as one clock in milliseconds. Every style is a function of
 * it, so a skip and the still version are the same thing: the clock put at its end. No React here;
 * the easings are worklets, so the UI thread can call them.
 */

export interface PromotionScene {
  /** The Division before. Null for a first Division, which starts from an empty ball. */
  from: DivisionLevel | null;
  to: DivisionLevel;
}

const PIECES: readonly BallPieceName[] = ["pentagon", 0, 1, 2, 3, 4];

/** The pieces a new Division adds to the ball, in the order they land. */
export function landingPieces({ from, to }: PromotionScene): BallPieceName[] {
  return PIECES.slice(from ?? 0, to);
}

/** How long a piece flies before it lands. */
export const FLIGHT_MS = 330;
/** How long the new metal takes to spread over the ball. */
export const SPREAD_MS = 460;
/** When the Elo starts to count. */
export const COUNT_FROM_MS = 150;

const FIRST_LANDING_MS = 900;
const BETWEEN_LANDINGS_MS = 170;

export interface PromotionTimeline {
  /** When each piece lands. The last gives the success haptic, the earlier ones a tick. */
  lands: number[];
  /** The last landing. The glow, the beams and the sparks start here. */
  landed: number;
  /** The new metal starts to spread. */
  spread: number;
  /** The light starts to cross the new badge, once its metal is whole. */
  shine: number;
  /** The Elo has reached its new number, just before the last landing. */
  counted: number;
  words: number;
  continueAt: number;
  /** The last sparks have settled. Nothing moves after this. */
  end: number;
}

export function promotionTimeline(scene: PromotionScene): PromotionTimeline {
  const lands = landingPieces(scene).map((_, i) => FIRST_LANDING_MS + i * BETWEEN_LANDINGS_MS);
  const landed = lands[lands.length - 1]!;
  const words = landed + 320;
  const spread = landed + 40;
  return {
    lands,
    landed,
    spread,
    shine: spread + SPREAD_MS + 20,
    counted: landed - 120,
    words,
    continueAt: words + 180,
    end: words + 1100,
  };
}

/** How much of the time between `from` and `to` has passed at `now`, from 0 to 1. */
export function elapsedPart(now: number, from: number, to: number): number {
  "worklet";
  return Math.min(1, Math.max(0, (now - from) / (to - from)));
}

export function easeIn(p: number): number {
  "worklet";
  return p * p * p;
}

export function easeOut(p: number): number {
  "worklet";
  return 1 - Math.pow(1 - p, 3);
}

export function easeInOut(p: number): number {
  "worklet";
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

/** Goes a little past 1, then settles on it. */
export function backOut(p: number): number {
  "worklet";
  return 1 + 2.9 * Math.pow(p - 1, 3) + 1.9 * Math.pow(p - 1, 2);
}

/** Up and back down again: 0, 1, 0. */
export function bump(p: number): number {
  "worklet";
  return p <= 0 || p >= 1 ? 0 : Math.sin(p * Math.PI);
}
