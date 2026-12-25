/**
 * PROTOTYPE (map #250, ticket #253 "The Promotion animation, tried on your iPhone"). Never merge.
 *
 * One clock, in milliseconds, drives everything. Every style is a function of it, so a skip, the
 * still version and slow motion are the same thing: the clock put somewhere else.
 */
import type { DivisionLevel } from "@footconnect/shared";

export type VariantKey = "A" | "B" | "C";
export const VARIANTS: { key: VariantKey; name: string; idea: string }[] = [
  { key: "A", name: "The stitch", idea: "Your Elo counts past the line. The new panel flies in, is stitched on, and its metal spreads over the whole ball." },
  { key: "B", name: "The strike", idea: "The old badge is kicked away, spinning. The new one comes back at you and lands." },
  { key: "C", name: "The climb", idea: "The camera climbs the ladder of all six badges and stops on yours. The next one waits above." },
];

/** `from` is null for a first Division, at the end of Placement. */
export type Scene = { from: DivisionLevel | null; to: DivisionLevel };

export type Timeline = {
  /** When each thing lands: every panel in A, one landing in B and C. The last gives the big haptic. */
  lands: number[];
  land: number;
  words: number;
  button: number;
  end: number;
};

export const FLIGHT = 330;

/** A's pieces, in the order they land: -1 is the pentagon in the middle, 0 to 4 are the panels. */
export function pieces({ from, to }: Scene): number[] {
  const start = from === null ? -1 : from - 1;
  return Array.from({ length: to - 1 - start }, (_, i) => start + i);
}

export function timeline(variant: VariantKey, scene: Scene): Timeline {
  const steps = scene.to - (scene.from ?? 0);
  let lands: number[];
  if (variant === "A") lands = pieces(scene).map((_, i) => 900 + i * 170);
  else if (variant === "B") lands = [1150];
  else lands = [300 + 650 + (steps - 1) * 160];
  const land = lands[lands.length - 1]!;
  const words = land + (variant === "A" ? 320 : 160);
  return { lands, land, words, button: words + 180, end: words + 1100 };
}

// Worklet helpers.
export function part(t: number, from: number, to: number): number {
  "worklet";
  return Math.min(1, Math.max(0, (t - from) / (to - from)));
}
export function easeOut(p: number): number {
  "worklet";
  return 1 - Math.pow(1 - p, 3);
}
export function easeIn(p: number): number {
  "worklet";
  return p * p * p;
}
export function easeInOut(p: number): number {
  "worklet";
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}
/** Overshoots a little, then settles on 1. */
export function backOut(p: number, over = 1.9): number {
  "worklet";
  return 1 + (over + 1) * Math.pow(p - 1, 3) + over * Math.pow(p - 1, 2);
}
/** Up and back down again: 0, 1, 0. */
export function bump(p: number): number {
  "worklet";
  return p <= 0 || p >= 1 ? 0 : Math.sin(p * Math.PI);
}
